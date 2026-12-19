# Database schema

PostgreSQL (Supabase). Created by the files in `supabase/migrations/` (run in filename order).

## Inventory model

```
products ──< partner_inventory >── partners
                  │  (shop stock = partner_inventory.quantity)
                  └──< godown_inventory >── godowns      (godown stock = godown_inventory.quantity)
```

| Table | Purpose |
|---|---|
| `products` | Common product data. **Identity = item code + brand + type + genuine type/number** (unique index on the trimmed, lower-cased values). The same item code can therefore appear many times. ID/OD/WT/TH are text so original Excel values are preserved. |
| `partner_inventory` | One row per (product, partner): selling `rate`, `cost`, shop `quantity`, `shop_location`, `part2`, `vendor_id`, `min_stock`. Unique on (product_id, partner_id). |
| `godown_inventory` | One row per (stock line, godown): godown `quantity` and `location`. Shop and godown stock are separate buckets. |
| `partners`, `godowns`, `vendors`, `customers` | Reference data. One seeded walk-in customer (`is_walk_in`). |
| `sales`, `sale_items`, `payments` | Seller invoices. `sales.invoice_type` is `seller`; `sale_items` snapshots item code, description, brand, type, price and **unit cost at time of sale**, plus `partner_id`, stock bucket and `net_amount` (line total minus allocated invoice discount). Partner data is internal only. |
| `retailer_invoices`, `retailer_invoice_items` | Retailer invoices, stored separately from inventory-backed sales. Each line contains only a product/service description and amount; these invoices do not reference or deduct stock. Retailer headers retain cancellation metadata and an `updated_at` timestamp. Both invoice types share the per-year invoice number counter. |
| `stock_movements` | Append-only audit trail of every stock change: stock_in, stock_out, adjustment, sale, sale_reversal, transfer_in, transfer_out, import. Stores signed quantity and balance after. |
| `expenses`, `expense_categories` | Expense tracking (categories are configurable). |
| `shop_settings` | Single row: shop name/address/phone/footer, invoice prefix, currency, payment methods. |
| `invoice_counters` | Per-year counter for `RM-YYYY-NNNN` numbers. |
| `excel_imports`, `excel_import_errors` | Import history, per-row errors and an untouched copy of the uploaded rows (`original_rows`). |
| `audit_logs` | Who did what (stock actions, sales, cancellations, imports, product changes). |
| `profiles` | One row per Supabase Auth user (`role`: admin/operator, `is_active`). Created by a trigger on `auth.users`; the first user becomes admin. |

`v_inventory` is the read model used by every search/listing screen: one row per partner stock line with totals and stock value.

## Integrity rules enforced in the database

* `quantity >= 0` check on shop and godown buckets; money columns use `numeric(14,2)`.
* Foreign keys use `ON DELETE RESTRICT` for anything referenced by invoices or stock history (products can never be deleted out from under past invoices — the API archives them instead).
* Trigram (`pg_trgm`) indexes on item code, genuine number (also a punctuation-free form) and PART2 make partial search fast.
* `updated_at` triggers on all mutable tables.

## Functions (all run in a single transaction)

| Function | What it does |
|---|---|
| `apply_stock_delta` | Core primitive. Locks the stock line, changes exactly one bucket, refuses to go below zero, writes the movement. |
| `create_sale(jsonb)` | Invoice + items + payment + stock deduction atomically. Idempotent on `idempotency_key`. Items are processed in a fixed order (no deadlocks). |
| `cancel_sale` | Restores each item to the exact partner and bucket it came from, voids payments, marks cancelled. |
| `add_payment` | Later payment against an invoice (cannot exceed the balance). |
| `adjust_stock`, `transfer_stock` | Manual stock in/out/adjustment (optional vendor and new cost) and shop↔godown transfers. |
| `next_invoice_no` | `RM-<year>-<0000>`; rolled back with the transaction, so failed invoices never burn a number. |

## Row Level Security

RLS is enabled on every table. Policies allow access only to signed-in users whose profile is active, and the business functions are revoked from `anon`/`authenticated`. The Express API connects with the database owner role (via `DATABASE_URL`) and does its own authentication, so the browser never talks to the database directly.
