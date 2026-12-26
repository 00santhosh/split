import type { Paise } from "./money";

/** A saved name you can pick quickly in any split. */
export interface Person {
  id: string;
  name: string;
  /** Index into the colour palette, fixed per person so colours stay consistent everywhere. */
  colorIndex: number;
  /** Index into the 3D avatar list. Missing on names saved before avatars existed. */
  avatar?: number;
  lastUsedAt: number;
}

/** A person as they appear inside one split (a copy, so renaming later doesn't rewrite history). */
export interface SplitPerson {
  id: string;
  name: string;
  colorIndex: number;
  avatar?: number;
}

/** item = a product on the bill; discount = negative amount; charge = extra charge (delivery, GST added on top, round-off). */
export type LineKind = "item" | "discount" | "charge";

export type Assignment =
  /** Not tagged yet. Not counted in anyone's total. */
  | { type: "none" }
  /** Whole line belongs to one person. */
  | { type: "person"; personId: string }
  /** Equal split between these people. */
  | { type: "split"; personIds: string[] }
  /** Whole units per person (milk ×3 → 2 mine, 1 his). Units left over are shared by `sharedWith` (or untagged if empty). */
  | { type: "units"; units: Record<string, number>; sharedWith: string[] }
  /** Discount / charge spread in proportion to what each person bought. */
  | { type: "proportional" };

export interface Line {
  id: string;
  kind: LineKind;
  /** Exactly as printed on the bill. Empty for lines added by hand. */
  originalName: string;
  /** Readable name shown in the app. */
  name: string;
  qty: number;
  unitPrice: Paise;
  /** The line value we split on. GST-inclusive on most Indian bills. Negative for discounts. */
  total: Paise;
  taxGroup?: string | null;
  assignment: Assignment;
}

export interface BillMeta {
  storeName?: string | null;
  billDate?: string | null; // YYYY-MM-DD
  billNumber?: string | null;
  currency: string;
  /** Totals printed on the bill, used to check the scan. */
  printedGrandTotal?: Paise | null;
  printedItemCount?: number | null;
  printedTotalQty?: number | null;
  taxes?: { label: string; amount: Paise; includedInLines: boolean }[];
}

export interface Split {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  people: SplitPerson[];
  payerId: string;
  lines: Line[];
  bill: BillMeta;
  /** personId → has paid the payer back */
  paid: Record<string, boolean>;
  photoCount: number;
}

export type SplitStatus = "draft" | "waiting" | "settled";
