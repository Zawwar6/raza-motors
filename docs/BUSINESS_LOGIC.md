# Business logic & decisions

## Stock
* **Shop and godown are separate buckets.** They are never added together or deducted from one another automatically. The only way stock moves between them is an explicit transfer (`transfer_out` + `transfer_in` movements).
* Every change (stock-in, stock-out, correction, sale, sale reversal, transfer, Excel import) writes a `stock_movements` row.
* **Low stock** = total stock (shop + godown) ≤ the line's low-stock level (default 10, editable per line).
* Stock-in may carry a vendor and a new cost. The new cost replaces the line's cost for **future** sales; it does not rewrite history. (No weighted-average costing — cost is "latest purchase cost".)

## Identity and duplicates
* A product is identified by **item code + brand + type + genuine type/number**; a stock line is that product held by one **partner**. Nothing else is ever merged.
* Excel import: rows with the same identity as an existing line follow the chosen strategy — *Skip*, *Update* (replace rate/cost/locations, set quantities to the file's values) or *Add* (add file quantities to current stock). Rows with a different identity are always created as new records. Rows that repeat inside the file are treated the same way, in file order.
* PART2 is stored per partner stock line, so two partners holding the same product can carry different PART2 values without losing either.

## Billing
* Billing offers **Retailer Invoice** and **Seller Invoice**. Retailer invoices store description/amount lines separately and never interact with inventory; Seller invoices retain the existing inventory-backed sale and payment flow.
* Completed Retailer invoices may be edited until cancelled. Cancellation is a soft cancellation: both invoice types remain in history; Seller cancellation restores stock and voids payments. Completed Seller invoices are otherwise immutable.
* The operator picks, per invoice item, the partner's stock line **and** the bucket (shop / a godown). Quantity cannot exceed that bucket.
* Partner names are stored on `sale_items` for internal tracking only. The customer-facing invoice endpoint, print layout and PDF never select partner data (verified by automated tests, including text extraction of the PDF).
* Invoice number format `RM-YYYY-NNNN` (prefix editable in Settings).
* **Walk-in customers must pay in full** (no credit without a customer record).
* Duplicate submissions are prevented by an idempotency key generated per invoice draft; concurrent overselling is prevented by row locks and `quantity >= 0`.
* **Cancelling** an invoice restores each item to the exact partner and bucket, and voids its payments (assumption: a cancelled sale is refunded). A cancelled invoice cannot be changed again.
* History is immutable: invoice lines keep the description, price and cost they were sold at.

## Money (reports and dashboard)
* **Net sales revenue** = invoice totals after discounts, completed invoices only.
* **COGS** = quantity × unit cost saved on the invoice line when sold.
* **Gross profit** = net sales revenue − COGS. **Net profit** = gross profit − expenses in the same period.
* **Cash collected** = non-voided payments by payment date. **Receivables** = outstanding balance on completed invoices. Unpaid invoices are never counted as cash.
* The invoice-level discount is spread over the lines in proportion to their value (rounding difference goes to the largest line) so **partner-wise profit** adds up exactly to invoice profit.
* Dates and "today" use the Asia/Karachi time zone.

## Open points to confirm with the business
1. Costing: latest-cost (current) vs weighted-average cost for repeated stock-ins.
2. Whether cancelling a paid invoice should record a refund payment (currently payments are simply voided).
3. Whether low-stock levels should differ per category rather than per line.
