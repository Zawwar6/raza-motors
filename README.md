# Raza Motors Management System

Inventory, partner stock, godowns, billing, sales, customers, vendors, expenses, reports and Excel import for an automobile spare-parts business with three partners (Salman, Zawwar, Irfan) operating from one shop.

* **Frontend:** React 18 + Vite + Tailwind (light theme), React Router, Recharts, React Hook Form + Zod, react-to-print
* **Backend:** Node.js + Express (ES modules), Zod validation, PDFKit, SheetJS
* **Database/Auth:** Supabase (PostgreSQL + Supabase Auth). Business-critical logic (invoice creation, stock deduction, cancellation, transfers) runs as PostgreSQL functions inside transactions.

```
raza-motors/
├── frontend/   React app            ├── supabase/migrations/  schema, functions, RLS, seed data
├── backend/    Express API + tests  └── docs/                 schema, API, business rules
```

## 1. Prerequisites
Node.js 18+ (developed on 22), a free Supabase project.

## 2. Create the database
In the Supabase dashboard open **SQL Editor** and run these files **in order** (or use the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`):

1. `supabase/migrations/20260101000001_schema.sql`
2. `supabase/migrations/20260101000002_functions.sql`
3. `supabase/migrations/20260101000003_rls.sql`
4. `supabase/migrations/20260101000004_reference_data.sql` (partners, godown, walk-in customer, settings, expense categories)

## 3. Create the operator login
Supabase dashboard → **Authentication → Users → Add user** (tick *Auto Confirm User*). The first user created automatically becomes the **administrator**. More users can be added later from *Settings → Users*.

## 4. Configure the environment
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env     # optional in development
```
Fill `backend/.env` (all values are in Supabase → Project Settings):

| Variable | Where to find it |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Settings → API (**secret, server only**) |
| `DATABASE_URL` | Settings → Database → Connection string (use the **Session pooler** string; replace the password) |
| `CORS_ORIGIN` | Your frontend URL (default `http://localhost:5173`) |

If anything is missing the API says so on startup and the login page shows which variables are missing.

## 5. Run
```bash
npm run install:all
npm run dev          # API on :4000, app on http://localhost:5173
```
Sign in, then open **Excel import** and upload your inventory sheet (a template is downloadable from that page).

Production: `npm run build` (frontend → `frontend/dist`, serve it with any static host and set `VITE_API_URL` to your API URL, e.g. `https://api.example.com/api`), and `npm start` for the API. Put the API behind HTTPS.

## 6. Tests
```bash
# needs a disposable PostgreSQL database whose name contains "test"
export TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/raza_test
npm test
```
30 integration tests run against a real PostgreSQL with the actual migrations and your real `ZAWWAR.xlsx`: Excel import (misspelled headers, trimmed values, duplicates), search by item code / genuine number / PART2, three-partner invoice, stock deduction per partner and bucket, partner names never on the invoice (JSON and PDF text), cancellation restore, shop/godown independence, negative-stock and duplicate-submission protection (including concurrent requests), reports and profit arithmetic. (The test database stands in for Supabase's `auth` schema with a small stub in `supabase/tests/`.)

## Using the system
* **Search** (header or Inventory): item code, genuine type & number (`80327-32478` or `8032732478`) or PART2. Every partner/brand variation is listed, with shop and godown stock shown separately.
* **Billing → Create invoice:** choose Retailer Invoice for description/amount-only lines, or Seller Invoice for the existing inventory-backed flow. Retailer invoices do not affect stock; seller invoices retain stock deduction, quantity/price/discount and payment handling. Both can be viewed, printed or downloaded as PDFs.
* **Cancel** an invoice from *Sales → open sale*; stock returns to the exact partner and bucket.
* **Reports:** 12 reports with date filters, partner filter, Excel/PDF export and print.

## Security notes
No secrets in the frontend; service-role key and DB URL are server-only. All input is validated with Zod and queries are parameterised. Helmet, CORS allow-list, rate limiting, RLS on every table, audit log. The `xlsx` (SheetJS 0.18.5) package has published advisories for maliciously crafted files — only upload spreadsheets you trust (the importer is for the operator's own files).

See `docs/` for the schema, API reference and the business rules/assumptions (please review `docs/BUSINESS_LOGIC.md`, "Open points").
