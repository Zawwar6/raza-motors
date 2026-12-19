import { Link, useNavigate } from 'react-router-dom';
import { FileDown, Plus, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import SalesList from '../../sales/components/SalesList.jsx';
import { invoicePdf, listInvoices } from '../services/billingService.js';
import { saveBlob, errorMessage } from '../../../lib/api.js';

export default function BillingPage() {
  const nav = useNavigate();
  const download = async (r) => { try { saveBlob(await invoicePdf(r.id), `${r.invoice_no}.pdf`); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <>
      <PageHeader title="Billing" description="Create invoices, and view, reprint or download previous ones."
        actions={<Link to="/billing/new" className="btn-primary"><Plus className="h-4 w-4" />Create invoice</Link>} />
      <SalesList showTotals={false} listFn={listInvoices} showInvoiceType onOpen={(r) => nav(`/billing/${r.id}`)}
        actions={(r) => (<>
          <button className="btn-icon" aria-label="Reprint" title="Open & print" onClick={() => nav(`/billing/${r.id}?print=1`)}><Printer className="h-4 w-4" /></button>
          <button className="btn-icon" aria-label="Download PDF" title="Download PDF" onClick={() => download(r)}><FileDown className="h-4 w-4" /></button></>)} />
    </>
  );
}
