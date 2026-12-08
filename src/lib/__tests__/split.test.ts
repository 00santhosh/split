import { describe, expect, it } from "vitest";
import { allocate, formatMoney, parseRupeeInput, toPaise } from "../money";
import { checkBill } from "../check";
import { computeSummary, splitAllUntagged, splitStatus } from "../split";
import { scanToLines } from "../scan-schema";
import { DMART_BILL } from "../fixtures/dmart-bill";
import type { Line, Split, SplitPerson } from "../types";

const ME: SplitPerson = { id: "me", name: "Santhosh", colorIndex: 0 };
const RM: SplitPerson = { id: "rm", name: "Ravi", colorIndex: 1 };
const X: SplitPerson = { id: "x", name: "Arun", colorIndex: 2 };

function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0);
}

describe("money", () => {
  it("converts rupees to integer paise without float errors", () => {
    expect(toPaise(1.005)).toBe(101);
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise("₹1,234.50")).toBe(123450);
    expect(toPaise(-42)).toBe(-4200);
  });
  it("parses typed input", () => {
    expect(parseRupeeInput("12.5")).toBe(1250);
    expect(parseRupeeInput("abc")).toBeNull();
    expect(parseRupeeInput("1.234")).toBeNull();
    expect(parseRupeeInput("-5")).toBe(-500);
  });
  it("formats rupees", () => {
    expect(formatMoney(123450)).toBe("₹1,234.50");
    expect(formatMoney(-500)).toBe("−₹5.00");
  });
  it("allocate always adds up exactly and is deterministic", () => {
    expect(allocate(10001, [1, 1, 1])).toEqual([3334, 3334, 3333]);
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(100, [1, 1, 1], 1)).toEqual([33, 34, 33]);
    expect(allocate(101, [1, 1, 1], 2)).toEqual([34, 33, 34]);
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocate(8400, [2, 1])).toEqual([5600, 2800]);
    for (let t = -1000; t < 5000; t += 37) {
      for (const w of [[1, 2, 3], [7, 0, 5], [1], [3, 3, 3, 1]]) {
        expect(sum(allocate(t, w))).toBe(t);
      }
    }
  });
});

describe("scan → lines → check", () => {
  it("turns the fixture into lines that match the bill total", () => {
    const { lines, bill } = scanToLines(DMART_BILL);
    expect(lines).toHaveLength(9);
    expect(lines[8]).toMatchObject({ kind: "discount", total: -4200, assignment: { type: "proportional" } });
    const c = checkBill(lines, bill);
    expect(c.linesTotal).toBe(100000);
    expect(c.issues).toEqual([]);
    expect(c.ok).toBe(true);
  });

  it("flags a misread line and points to it", () => {
    const { lines, bill } = scanToLines(DMART_BILL);
    // Model read curd as 189 → 198
    lines[1] = { ...lines[1], total: 19800 };
    const c = checkBill(lines, bill);
    expect(c.ok).toBe(false);
    expect(c.diff).toBe(900);
    expect(c.suspectLineIds[0]).toBe(lines[1].id);
    expect(c.issues.map((i) => i.kind)).toEqual(["line-math", "total"]);
  });

  it("flags a duplicated line and a wrong item count", () => {
    const { lines, bill } = scanToLines(DMART_BILL);
    const dup = { ...lines[4], id: "dup" };
    lines.splice(5, 0, dup);
    const c = checkBill(lines, bill);
    expect(c.diff).toBe(2800);
    expect(c.suspectLineIds).toContain("dup");
    expect(c.issues.map((i) => i.kind)).toEqual(["total", "count", "qty"]);
  });
});

describe("splitting the fixture", () => {
  function setup(): Split {
    const { lines, bill } = scanToLines(DMART_BILL);
    const people = [ME, RM];
    const tag = (i: number, a: Line["assignment"]) => (lines[i] = { ...lines[i], assignment: a });
    tag(0, { type: "units", units: { me: 2, rm: 1 }, sharedWith: [] }); // milk ×3: 2 mine, 1 his
    tag(1, { type: "units", units: { me: 1, rm: 8 }, sharedWith: [] }); // curd ×9: 1 mine, 8 his
    tag(2, { type: "person", personId: "rm" }); // toothbrush
    tag(3, { type: "split", personIds: ["me", "rm"] }); // onion
    tag(4, { type: "split", personIds: ["me", "rm"] }); // salt
    tag(5, { type: "split", personIds: ["me", "rm"] }); // surf
    tag(6, { type: "units", units: { me: 1 }, sharedWith: ["me", "rm"] }); // bread ×2: 1 mine, 1 shared
    tag(7, { type: "person", personId: "me" }); // maggi
    return { id: "s", title: "t", createdAt: 0, updatedAt: 0, people, payerId: "me", lines, bill, paid: {}, photoCount: 0 };
  }

  it("matches hand-worked numbers and adds up to the bill exactly", () => {
    const s = setup();
    const r = computeSummary(s);
    // Ravi's items: milk 28 + curd 168 + toothbrush 199 + onion 25 + salt 14 + surf 117 + bread 22.50 = 573.50
    // Santhosh: milk 56 + curd 21 + onion 25 + salt 14 + surf 117 + bread 67.50 + maggi 168 = 468.50
    expect(r.byId.rm.own + r.byId.rm.shared).toBe(57350);
    expect(r.byId.me.own + r.byId.me.shared).toBe(46850);
    // Coupon −42 split 573.50 : 468.50 → −23.11.. / −18.88..
    expect(r.byId.rm.extras + r.byId.me.extras).toBe(-4200);
    expect(r.byId.rm.total + r.byId.me.total).toBe(100000);
    expect(r.untagged).toBe(0);
    expect(r.untaggedLineCount).toBe(0);
    expect(splitStatus(s, r)).toBe("waiting");
    expect(splitStatus({ ...s, paid: { rm: true } }, r)).toBe("settled");
  });

  it("keeps untagged money separate and never loses a paisa", () => {
    const s = setup();
    s.lines[5] = { ...s.lines[5], assignment: { type: "none" } }; // surf untagged
    s.lines[0] = { ...s.lines[0], assignment: { type: "units", units: { me: 1 }, sharedWith: [] } }; // 2 milk left untagged
    const r = computeSummary(s);
    expect(r.untaggedLineCount).toBe(2);
    expect(r.untagged).toBeLessThan(0 + 23400 + 5600); // includes its share of the discount
    expect(r.byId.me.total + r.byId.rm.total + r.untagged).toBe(100000);
    expect(splitStatus(s, r)).toBe("draft");

    const fixed = computeSummary({ ...s, lines: splitAllUntagged(s.lines, s.people) });
    expect(fixed.untagged).toBe(0);
    expect(fixed.untaggedLineCount).toBe(0);
    expect(fixed.byId.me.total + fixed.byId.rm.total).toBe(100000);
  });

  it("splits uneven amounts across 3 people to the exact paisa", () => {
    const s = setup();
    s.people = [ME, RM, X];
    s.lines = splitAllUntagged(s.lines.map((l) => (l.kind === "item" ? { ...l, assignment: { type: "none" } } : l)), s.people);
    const r = computeSummary(s);
    const totals = r.people.map((p) => p.total);
    expect(sum(totals)).toBe(100000);
    // Odd paise rotate between people, so nobody is more than 1 paisa off a fair third.
    expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(1);
    // ...and the same input always gives the same answer.
    expect(computeSummary(s).people.map((p) => p.total)).toEqual(totals);
  });
});
