import type { ScanResult } from "../scan-schema";

/**
 * Test bill, shaped exactly like the model's JSON.
 * Items 1,042.00 − coupon 42.00 = 1,000.00. Bill prints "Items: 8  Qty: 19" (weighed onion counted as 1).
 * Used by the unit tests and by "Try a sample bill" in the app.
 */
export const DMART_BILL: ScanResult = {
  is_bill: true,
  problem: null,
  store_name: "DMart",
  bill_date: "2026-11-29",
  bill_number: "4471-0093",
  currency: "INR",
  lines: [
    { original_name: "AMUL TAAZA HMGD MLK 500ML", readable_name: "Amul Taaza milk 500 ml", qty: 3, unit_price: 28, line_total: 84, tax_group: "A" },
    { original_name: "AMUL MASTI DAHI CUP 200G", readable_name: "Amul Masti curd 200 g", qty: 9, unit_price: 21, line_total: 189, tax_group: "B" },
    { original_name: "COL360VW M B2G1F TB", readable_name: "Colgate 360 toothbrush (buy 2 get 1)", qty: 1, unit_price: 199, line_total: 199, tax_group: "D" },
    { original_name: "ONION LOOSE", readable_name: "Onion (loose)", qty: 1.25, unit_price: 40, line_total: 50, tax_group: "A" },
    { original_name: "TATA SALT 1KG", readable_name: "Tata salt 1 kg", qty: 1, unit_price: 28, line_total: 28, tax_group: "A" },
    { original_name: "SURF EXL MATIC FL 1KG", readable_name: "Surf Excel Matic front load 1 kg", qty: 1, unit_price: 234, line_total: 234, tax_group: "D" },
    { original_name: "BRIT BRD SNDWCH 400G", readable_name: "Britannia sandwich bread 400 g", qty: 2, unit_price: 45, line_total: 90, tax_group: "A" },
    { original_name: "MAGGI 2MIN MSL 12P", readable_name: "Maggi masala noodles (12 pack)", qty: 1, unit_price: 168, line_total: 168, tax_group: "C" },
  ],
  adjustments: [{ label: "Coupon discount", amount: -42 }],
  subtotal: 1042,
  taxes: [
    { label: "GST 0%", amount: 0, included_in_lines: true },
    { label: "GST 5%", amount: 9.05, included_in_lines: true },
    { label: "GST 12%", amount: 18, included_in_lines: true },
    { label: "GST 18%", amount: 66.05, included_in_lines: true },
  ],
  grand_total: 1000,
  printed_item_count: 8,
  printed_total_qty: 19,
};
