# API documentation

Base URL: `/api`. All routes except `/api/health`, `/api/auth/login` and `/api/auth/refresh` need `Authorization: Bearer <access token>`.

Responses: `{ "success": true, "data": ..., "meta": { page, limit, total, totalPages, ... } }` or
`{ "success": false, "error": { "message": "...", "details": ... } }`.
Status codes: 200/201 success · 400 validation · 401 not signed in · 403 forbidden · 404 not found · 409 business-rule conflict (insufficient stock, duplicate, already cancelled…) · 503 not configured.

Pagination: `?page=1&limit=25`.

## Auth
`POST /auth/login {email,password}` → `{session:{accessToken,refreshToken,expiresAt}, user}` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/me` · `PUT /auth/profile` · `POST /auth/change-password` · `GET|POST /auth/users` (admin).

## Products & search
`GET /products` and `GET /products/search` — query: `q` (item code, genuine type/number or PART2; partial, case-insensitive, punctuation-insensitive), `includeDescription`, `partnerId`, `brand`, `type`, `location`, `vendorId`, `lowStock`, `inStock`, `sort`, `dir`, `page`, `limit`. Returns **every** partner/brand variation.
`GET /products/suggest?q=` · `GET /products/:id` · `POST /products` (product + first partner line + opening stock) · `PUT /products/:id` · `DELETE /products/:id` (blocked while stock remains; archived if it has history).

## Inventory
`GET /inventory` (same filters) · `GET /inventory/summary` · `GET /inventory/filters` · `GET /inventory/partner/:partnerId` · `GET /inventory/:id` · `POST /inventory` (add partner line to a product) · `PUT /inventory/:id` · `DELETE /inventory/:id` · `POST /inventory/adjust {partner_inventory_id, location: shop|godown, godown_id?, movement_type: stock_in|stock_out|adjustment, quantity, vendor_id?, cost?, note?}` · `GET /inventory/movements`.

## Partners / godowns
`GET|POST /partners` · `PUT /partners/:id` · `GET /partners/:id/summary` (stock + sales + profit, `range`) · `GET /partners/:id/sales`
`GET|POST /godowns` · `PUT /godowns/:id` · `GET /godowns/inventory` · `POST /godowns/transfer {partner_inventory_id, direction: shop_to_godown|godown_to_shop, quantity, godown_id?, godown_location?}`

## Sales & billing
`GET /sales` · `GET /sales/:id` (internal view, includes partners) · `POST /sales` · `POST /sales/:id/cancel {reason}` · `POST /sales/:id/payments`
`POST /billing/create` — body: `{ idempotency_key, customer_id?, sale_date?, discount?, amount_paid?, payment_method?, notes?, items: [{ partner_inventory_id, location, godown_id?, quantity, unit_price, discount? }] }`. Returns `201` for a new invoice or `200 {duplicate:true}` when the same `idempotency_key` was already used.
`GET /billing/stock-options?q=` · `GET /billing/invoices` · `GET /billing/invoices/:id` (**customer-facing, never contains partner data**) · `GET /billing/invoices/:id/pdf`

## Customers, vendors, expenses, settings
`GET|POST /customers`, `GET|PUT /customers/:id` · `GET|POST /vendors`, `GET|PUT|DELETE /vendors/:id` · `GET|POST /expenses`, `PUT|DELETE /expenses/:id`, `GET /expenses/summary?groupBy=day|month`, `GET|POST /expenses/categories`, `PUT /expenses/categories/:id` · `GET|PUT /settings` (PUT admin only) · `GET /settings/audit-logs`.

## Reports
`GET /reports` (catalog) · `GET /reports/dashboard?range=today|yesterday|last_7_days|last_30_days|this_month|prev_month|custom&from&to`
`GET /reports/:type` where type ∈ `daily_sales monthly_sales yearly_sales partner_sales product_sales inventory godown_stock low_stock stock_movements expenses revenue profit` (aliases `sales`). Filters: `range/from/to`, `partnerId`, `q`, `groupBy` (revenue/profit). Add `&format=xlsx` or `&format=pdf` to download.

## Excel
`GET /excel/template` · `POST /excel/preview` (multipart `file`, optional `mapping` JSON) · `POST /excel/validate` (re-check edited rows) · `POST /excel/import {fileName, strategy: skip|update|add, mapping, rows:[{rowNumber, raw, data, skip}]}` · `GET /excel/import-history` · `GET /excel/import-history/:id` · `GET /excel/import-history/:id/original`.
