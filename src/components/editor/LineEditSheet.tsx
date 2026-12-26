"use client";

import { TrashBinMinimalisticIcon } from "@solar-icons/react/linear";
import { useState } from "react";
import { paiseToInput, parseRupeeInput } from "@/lib/money";
import { defaultAssignment } from "@/lib/split";
import type { Line, LineKind } from "@/lib/types";
import { Button, Field, Sheet, inputClass } from "../ui";

export type EditTarget = { mode: "edit"; line: Line } | { mode: "new"; kind: LineKind } | null;

const titles: Record<LineKind, string> = { item: "item", discount: "discount", charge: "extra charge" };

export function LineEditSheet({
  target,
  onClose,
  onSave,
  onDelete,
  newId,
}: {
  target: EditTarget;
  onClose: () => void;
  onSave: (line: Line) => void;
  onDelete: (id: string) => void;
  newId: () => string;
}) {
  return (
    <Sheet
      open={!!target}
      onClose={onClose}
      title={!target ? "" : target.mode === "new" ? `Add ${titles[target.kind]}` : `Edit ${titles[target.line.kind]}`}
    >
      {target && (
        <LineForm
          key={target.mode === "edit" ? target.line.id : `new-${target.kind}`}
          target={target}
          onSave={onSave}
          onDelete={onDelete}
          newId={newId}
        />
      )}
    </Sheet>
  );
}

function LineForm({
  target,
  onSave,
  onDelete,
  newId,
}: {
  target: NonNullable<EditTarget>;
  onSave: (line: Line) => void;
  onDelete: (id: string) => void;
  newId: () => string;
}) {
  const base: Line =
    target.mode === "edit"
      ? target.line
      : {
          id: newId(),
          kind: target.kind,
          originalName: "",
          name: target.kind === "discount" ? "Discount" : target.kind === "charge" ? "Extra charge" : "",
          qty: 1,
          unitPrice: 0,
          total: 0,
          taxGroup: null,
          assignment: defaultAssignment(target.kind),
        };
  const isItem = base.kind === "item";
  const [name, setName] = useState(base.name);
  const [qty, setQty] = useState(String(base.qty));
  const [price, setPrice] = useState(base.unitPrice ? paiseToInput(Math.abs(base.unitPrice)) : "");
  const [total, setTotal] = useState(base.total ? paiseToInput(Math.abs(base.total)) : "");
  const [err, setErr] = useState("");

  const recalc = (q: string, p: string) => {
    const qn = Number(q);
    const pp = parseRupeeInput(p);
    if (qn > 0 && pp !== null) setTotal(paiseToInput(Math.round(qn * pp)));
  };

  const save = () => {
    const t = parseRupeeInput(total);
    if (!name.trim()) return setErr("Give it a name.");
    if (t === null || t === 0) return setErr("Enter an amount, like 45 or 45.50.");
    const signed = base.kind === "discount" ? -Math.abs(t) : Math.abs(t);
    if (!isItem) {
      onSave({ ...base, name: name.trim(), qty: 1, unitPrice: signed, total: signed });
      return;
    }
    const qn = Number(qty);
    if (!(qn > 0)) return setErr("Quantity must be more than 0.");
    const p = price.trim() ? parseRupeeInput(price) : Math.round(signed / qn);
    if (p === null) return setErr("Unit price should look like 28 or 28.50.");
    let assignment = base.assignment;
    // Units only make sense for whole quantities; if qty changed, start that line's units over.
    if (assignment.type === "units" && (qn !== base.qty || !Number.isInteger(qn))) assignment = defaultAssignment("item");
    onSave({ ...base, name: name.trim(), qty: qn, unitPrice: p, total: signed, assignment });
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {base.originalName && base.originalName !== name && (
        <div className="rounded-xl bg-surface-2 px-3 py-2 ring-1 ring-inset ring-line">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-ink-2">On the bill</span>
          <span className="font-mono text-sm">{base.originalName}</span>
        </div>
      )}
      <Field label="Name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="sentences" />
      </Field>
      {isItem && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity">
            <input
              className={`${inputClass} money`}
              inputMode="decimal"
              value={qty}
              onChange={(e) => {
                setQty(e.target.value);
                recalc(e.target.value, price);
              }}
            />
          </Field>
          <Field label="Unit price (₹)">
            <input
              className={`${inputClass} money`}
              inputMode="decimal"
              value={price}
              placeholder="0.00"
              onChange={(e) => {
                setPrice(e.target.value);
                recalc(qty, e.target.value);
              }}
            />
          </Field>
        </div>
      )}
      <Field
        label={isItem ? "Line total (₹)" : base.kind === "discount" ? "Discount amount (₹)" : "Charge amount (₹)"}
        hint={
          isItem
            ? "The amount printed for this line. GST is usually already included."
            : "Spread across people in proportion to what each bought. You can change that on the Assign step."
        }
      >
        <input className={`${inputClass} money`} inputMode="decimal" value={total} placeholder="0.00" onChange={(e) => setTotal(e.target.value)} />
      </Field>
      {err && <p className="text-sm text-danger" role="alert">{err}</p>}
      <div className="flex gap-2 pt-1">
        {target.mode === "edit" && (
          <Button variant="ghost" className="text-danger hover:bg-danger-bg" icon={<TrashBinMinimalisticIcon className="size-5" />} onClick={() => onDelete(base.id)}>
            Delete
          </Button>
        )}
        <Button type="submit" variant="primary" className="flex-1">
          {target.mode === "new" ? "Add" : "Save"}
        </Button>
      </div>
    </form>
  );
}
