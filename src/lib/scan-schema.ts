import { z } from "zod";
import { toPaise } from "./money";
import { newId } from "./id";
import { defaultAssignment } from "./split";
import type { BillMeta, Line } from "./types";

/**
 * What the vision model must return. Amounts are in rupees as printed (the server converts to paise).
 * Kept in one place so the prompt, the model's JSON schema and the validator never drift apart.
 */
export const ScanLineSchema = z.object({
  original_name: z.string(),
  readable_name: z.string(),
  qty: z.number(),
  unit_price: z.number().nullable(),
  line_total: z.number(),
  tax_group: z.string().nullable(),
});

export const ScanResultSchema = z.object({
  is_bill: z.boolean(),
  /** null, or a short reason the photo can't be read fully: "blurry", "cut_off", "not_a_bill", "glare" */
  problem: z.string().nullable(),
  store_name: z.string().nullable(),
  bill_date: z.string().nullable(),
  bill_number: z.string().nullable(),
  currency: z.string().nullable(),
  lines: z.array(ScanLineSchema),
  adjustments: z.array(z.object({ label: z.string(), amount: z.number() })),
  subtotal: z.number().nullable(),
  taxes: z.array(z.object({ label: z.string(), amount: z.number(), included_in_lines: z.boolean() })),
  grand_total: z.number().nullable(),
  printed_item_count: z.number().nullable(),
  printed_total_qty: z.number().nullable(),
});

export type ScanResult = z.infer<typeof ScanResultSchema>;

const S = (nullable = false) => ({ type: "STRING", nullable });
const N = (nullable = false) => ({ type: "NUMBER", nullable });
const B = { type: "BOOLEAN" };

/** The same schema in Gemini's `responseSchema` (OpenAPI subset) format. */
export const geminiResponseSchema = {
  type: "OBJECT",
  properties: {
    is_bill: B,
    problem: S(true),
    store_name: S(true),
    bill_date: S(true),
    bill_number: S(true),
    currency: S(true),
    lines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          original_name: S(),
          readable_name: S(),
          qty: N(),
          unit_price: N(true),
          line_total: N(),
          tax_group: S(true),
        },
        required: ["original_name", "readable_name", "qty", "unit_price", "line_total", "tax_group"],
        propertyOrdering: ["original_name", "readable_name", "qty", "unit_price", "line_total", "tax_group"],
      },
    },
    adjustments: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { label: S(), amount: N() },
        required: ["label", "amount"],
      },
    },
    subtotal: N(true),
    taxes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { label: S(), amount: N(), included_in_lines: B },
        required: ["label", "amount", "included_in_lines"],
      },
    },
    grand_total: N(true),
    printed_item_count: N(true),
    printed_total_qty: N(true),
  },
  required: [
    "is_bill", "problem", "store_name", "bill_date", "bill_number", "currency", "lines", "adjustments",
    "subtotal", "taxes", "grand_total", "printed_item_count", "printed_total_qty",
  ],
  propertyOrdering: [
    "is_bill", "problem", "store_name", "bill_date", "bill_number", "currency", "lines", "adjustments",
    "subtotal", "taxes", "grand_total", "printed_item_count", "printed_total_qty",
  ],
};

export const SCAN_PROMPT = `You read shop bills / receipts (mostly Indian: supermarkets, restaurants, pharmacies).
The images are photos of ONE bill. If there are several photos they are parts of the same long bill, in order; they may overlap, so never list the same printed line twice.

Return JSON only, following the schema exactly.

Rules:
- is_bill: false if the image is not a bill or receipt. Then return empty lists and nulls.
- problem: null if fully readable; otherwise a short code: "blurry", "cut_off", "glare", "not_a_bill".
- lines: one entry per product line printed on the bill, in printed order.
  - original_name: the item text exactly as printed (keep abbreviations).
  - readable_name: a short, plain-English name a shopper would recognise, e.g. "COL360VW M B2G1F TB" -> "Colgate 360 toothbrush". Include brand and size if printed.
  - qty: the quantity as printed (can be a decimal weight like 1.25 for kg items).
  - unit_price: price per unit (rate / MRP column actually charged), or null if not printed.
  - line_total: the amount charged for that line (the "Value"/"Amount" column). On Indian bills this already includes GST: do not add tax to it.
  - tax_group: GST group/code printed for that line (e.g. "A", "5%", "GST 18%"), else null.
- adjustments: anything after the items that changes what was paid, in rupees: discounts / coupons / savings actually deducted (NEGATIVE), round-off (+ or -), delivery / packing / service charges (positive), and taxes ONLY if they are added on top of the line amounts (restaurant style). Do not include taxes that are already inside the line amounts. Do not include "You saved" lines that are not deducted from the total.
- taxes: the GST/tax summary if printed, with included_in_lines = true when those taxes are already inside the line amounts.
- grand_total: the final amount payable / net amount.
- printed_item_count and printed_total_qty: only if the bill prints them (e.g. "Items: 24 Qty: 44"), else null.
- bill_date as YYYY-MM-DD. currency as an ISO code (INR for ₹ / Rs).
- Numbers are plain numbers in rupees (e.g. 1234.5), no currency symbols.
- Check: sum of line_total + sum of adjustments must equal grand_total. If it doesn't, re-read the lines before answering.`;

/** Convert the model's answer into app lines (integer paise) and bill info. */
export function scanToLines(r: ScanResult): { lines: Line[]; bill: BillMeta } {
  const lines: Line[] = r.lines.map((l) => {
    const total = toPaise(l.line_total);
    const qty = l.qty > 0 ? l.qty : 1;
    const unitPrice = l.unit_price !== null && l.unit_price !== undefined ? toPaise(l.unit_price) : Math.round(total / qty);
    return {
      id: newId(),
      kind: "item",
      originalName: l.original_name.trim(),
      name: (l.readable_name || l.original_name).trim(),
      qty,
      unitPrice,
      total,
      taxGroup: l.tax_group,
      assignment: defaultAssignment("item"),
    };
  });
  for (const a of r.adjustments) {
    const total = toPaise(a.amount);
    if (total === 0) continue;
    const kind = total < 0 ? "discount" : "charge";
    lines.push({
      id: newId(),
      kind,
      originalName: a.label,
      name: a.label,
      qty: 1,
      unitPrice: total,
      total,
      taxGroup: null,
      assignment: defaultAssignment(kind),
    });
  }
  return {
    lines,
    bill: {
      storeName: r.store_name,
      billDate: r.bill_date && /^\d{4}-\d{2}-\d{2}$/.test(r.bill_date) ? r.bill_date : null,
      billNumber: r.bill_number,
      currency: r.currency || "INR",
      printedGrandTotal: r.grand_total !== null ? toPaise(r.grand_total) : null,
      printedItemCount: r.printed_item_count !== null ? Math.round(r.printed_item_count) : null,
      printedTotalQty: r.printed_total_qty,
      taxes: r.taxes.map((t) => ({ label: t.label, amount: toPaise(t.amount), includedInLines: t.included_in_lines })),
    },
  };
}
