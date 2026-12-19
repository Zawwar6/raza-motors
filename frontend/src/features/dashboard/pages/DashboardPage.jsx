import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, CalendarDays, Wallet, Package, Boxes, AlertTriangle, Receipt, PiggyBank, Plus } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import DateRangeFilter from '../../../components/common/DateRangeFilter.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import EmptyState from '../../../components/common/EmptyState.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { getDashboard } from '../services/dashboardService.js';
import ChartCard from '../components/ChartCard.jsx';
import { SalesArea, SalesBars, HBars, Donut } from '../components/Charts.jsx';
import { fmtMoney, fmtNum, fmtDate, fmtDateTime, MOVEMENT_LABELS } from '../../../utils/format.jsx';

const Panel = ({ title, to, children }) => (
  <div className="card overflow-hidden">
    <div className="px-5 py-3.5 flex items-center justify-between border-b border-line">
      <h3 className="font-semibold">{title}</h3>{to && <Link to={to} className="text-[13px] text-primary hover:underline">View all</Link>}
    </div>
    {children}
  </div>
);
const mini = <EmptyState title="Nothing to show yet" />;

export default function DashboardPage() {
  const [f, setF] = useState({ range: 'this_month' });
  const { data, loading, error, reload } = useFetch(() => getDashboard(f), [f.range, f.from, f.to], { enabled: f.range !== 'custom' || (!!f.from && !!f.to) });
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const k = data?.kpis; const c = data?.charts; const t = data?.tables;
  const rangeLabel = data ? `${fmtDate(data.range.from)} – ${fmtDate(data.range.to)}` : '';
  const hasDaily = c?.daily?.some((d) => d.sales > 0);
  return (
    <>
      <PageHeader title="Dashboard" description={rangeLabel ? `Sales period: ${rangeLabel}` : 'Live business overview'}
        actions={<><DateRangeFilter value={f} onChange={setF} /><Link to="/billing/new" className="btn-primary"><Plus className="h-4 w-4" />New invoice</Link></>} />
      {!data ? <LoadingSpinner /> : (
        <div className={`space-y-5 ${loading ? 'opacity-70' : ''}`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard label="Today's sales" value={fmtMoney(k.todaySales)} icon={CalendarDays} />
            <KpiCard label="Monthly sales" value={fmtMoney(k.monthSales)} icon={TrendingUp} />
            <KpiCard label="Total sales" value={fmtMoney(k.totalSales)} hint={`Receivable: ${fmtMoney(k.receivables)}`} icon={Receipt} tone="success" />
            <KpiCard label="Estimated profit" value={fmtMoney(k.estimatedProfit)} hint="Gross profit − expenses in period" icon={PiggyBank} tone={k.estimatedProfit < 0 ? 'danger' : 'success'} />
            <KpiCard label="Total products" value={fmtNum(k.totalProducts)} hint={`${fmtNum(k.stockLines)} partner stock lines`} icon={Package} />
            <KpiCard label="Available stock" value={`${fmtNum(k.totalStockUnits)} units`} hint={`Shop ${fmtNum(k.shopUnits)} · Godown ${fmtNum(k.godownUnits)}`} icon={Boxes} />
            <KpiCard label="Low stock items" value={fmtNum(k.lowStock)} icon={AlertTriangle} tone={k.lowStock ? 'warning' : 'neutral'} />
            <KpiCard label="Expenses (period)" value={fmtMoney(k.totalExpenses)} icon={Wallet} tone="danger" />
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <ChartCard className="lg:col-span-2" title="Daily sales" subtitle="Net invoice totals per day" empty={!hasDaily}><SalesArea data={c.daily} /></ChartCard>
            <ChartCard title="Sales by partner" subtitle="Net revenue in period" empty={!c.byPartner.length}><SalesBars data={c.byPartner} x="partner" y="revenue" name="Revenue" /></ChartCard>
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <ChartCard title="Monthly sales" subtitle="Last 12 months" empty={!c.monthly.some((m) => m.sales > 0)}><SalesBars data={c.monthly} x="label" /></ChartCard>
            <ChartCard title="Yearly sales" empty={!c.yearly.length}><SalesBars data={c.yearly} x="year" color="#16A34A" /></ChartCard>
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <ChartCard title="Sales by product" subtitle="Top 8 item codes by revenue" empty={!c.byProduct.length}><HBars data={c.byProduct} label="item_code" value="revenue" /></ChartCard>
            <ChartCard title="Inventory distribution" subtitle="Units by partner" empty={!c.inventoryDistribution.some((x) => x.units > 0)}><Donut data={c.inventoryDistribution} name="partner" value="units" money={false} /></ChartCard>
            <ChartCard title="Expense overview" subtitle="By category in period" empty={!c.expenseOverview.length}><Donut data={c.expenseOverview} name="category" value="total" /></ChartCard>
          </div>

          <div className="grid xl:grid-cols-2 gap-4">
            <Panel title="Recent invoices" to="/billing">
              <DataTable empty={mini} rows={t.recentInvoices} columns={[
                { key: 'invoice_no', header: 'Invoice', render: (r) => <Link className="text-primary font-medium" to={`/billing/${r.id}`}>{r.invoice_no}</Link> },
                { key: 'customer_name', header: 'Customer' }, { key: 'sale_date', header: 'Date', render: (r) => fmtDate(r.sale_date) },
                { key: 'total', header: 'Total', align: 'right', render: (r) => fmtMoney(r.total) },
                { key: 'payment_status', header: 'Payment', render: (r) => <StatusBadge status={r.payment_status} /> }]} />
            </Panel>
            <Panel title="Recent sales (items)" to="/sales">
              <DataTable empty={mini} rows={t.recentSales} rowKey={(r) => r.invoice_no + r.item_code + r.amount} columns={[
                { key: 'invoice_no', header: 'Invoice' }, { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{r.description}</span></> },
                { key: 'partner', header: 'Partner' }, { key: 'quantity', header: 'Qty', align: 'right' },
                { key: 'amount', header: 'Amount', align: 'right', render: (r) => fmtMoney(r.amount) }]} />
            </Panel>
            <Panel title="Low stock products" to="/inventory?lowStock=true">
              <DataTable empty={<EmptyState title="Stock levels look healthy" />} rows={t.lowStock} rowKey="inventory_id" columns={[
                { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{r.brand}</span></> },
                { key: 'partner_name', header: 'Partner' },
                { key: 'total_qty', header: 'In stock', align: 'right', render: (r) => <span className="font-semibold text-warning">{r.total_qty}</span> },
                { key: 'min_stock', header: 'Min', align: 'right' }]} />
            </Panel>
            <Panel title="Top selling products">
              <DataTable empty={mini} rows={t.topSelling} rowKey="item_code" columns={[
                { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{r.description}</span></> },
                { key: 'units', header: 'Units', align: 'right' }, { key: 'revenue', header: 'Revenue', align: 'right', render: (r) => fmtMoney(r.revenue) }]} />
            </Panel>
            <Panel title="Recent stock movements" to="/inventory?tab=movements">
              <DataTable empty={mini} rows={t.recentMovements} rowKey={(r) => r.created_at + r.item_code + r.quantity} columns={[
                { key: 'created_at', header: 'When', render: (r) => fmtDateTime(r.created_at) },
                { key: 'item_code', header: 'Item' }, { key: 'partner_name', header: 'Partner' },
                { key: 'movement_type', header: 'Type', render: (r) => MOVEMENT_LABELS[r.movement_type] },
                { key: 'quantity', header: 'Change', align: 'right', render: (r) => <span className={r.quantity > 0 ? 'text-success font-semibold' : 'text-danger font-semibold'}>{r.quantity > 0 ? '+' : ''}{r.quantity}</span> }]} />
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
