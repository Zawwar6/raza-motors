import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { ArrowLeft, FileDown, Printer, Eye, CheckCircle2, Ban, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { cancelInvoice, getInvoice, invoicePdf } from '../services/billingService.js';
import InvoicePrint from '../components/InvoicePrint.jsx';
import RetailerInvoicePrint from '../components/RetailerInvoicePrint.jsx';
import { saveBlob, errorMessage } from '../../../lib/api.js';

export default function InvoiceViewPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const loc = useLocation();
  const ref = useRef(null);
  const { data: inv, loading, error, reload } = useFetch(() => getInvoice(id), [id]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const print = useReactToPrint({ contentRef: ref, documentTitle: inv?.invoice_no || 'Invoice', pageStyle: '@page { size: A4; margin: 0 } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' });
  useEffect(() => { if (sp.get('print') && inv) { const t = setTimeout(print, 400); return () => clearTimeout(t); } return undefined; }, [inv]); // eslint-disable-line
  const download = async () => {
    setPdfBusy(true);
    try { saveBlob(await invoicePdf(id), `${inv.invoice_no}.pdf`); } catch (e) { toast.error(errorMessage(e)); } finally { setPdfBusy(false); }
  };
  const cancel = async () => {
    setCancelBusy(true);
    try {
      await cancelInvoice(id);
      toast.success('Invoice cancelled');
      setCancelOpen(false);
      reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setCancelBusy(false); }
  };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !inv) return <LoadingSpinner />;
  return (
    <>
      <PageHeader title={`${inv.invoice_type === 'retailer' ? 'Retailer invoice' : 'Invoice'} ${inv.invoice_no}`} description={inv.invoice_type === 'retailer' ? 'A simple description-and-amount invoice.' : 'This is exactly what the customer receives. Partner names are never shown here.'}
        actions={<>
          <Link to="/billing" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Invoices</Link>
          {inv.invoice_type !== 'retailer' && <Link to={`/sales/${id}`} className="btn-secondary"><Eye className="h-4 w-4" />Internal details</Link>}
          {inv.invoice_type === 'retailer' && inv.status === 'completed' && <Link to={`/billing/${id}/edit`} className="btn-secondary"><Pencil className="h-4 w-4" />Edit</Link>}
          {inv.status === 'completed' && <button className="btn-danger" onClick={() => setCancelOpen(true)}><Ban className="h-4 w-4" />Cancel</button>}
          <button className="btn-secondary" onClick={download} disabled={pdfBusy}><FileDown className="h-4 w-4" />{pdfBusy ? 'Preparing…' : 'Download PDF'}</button>
          <button className="btn-primary" onClick={print}><Printer className="h-4 w-4" />Print</button></>} />
      {loc.state?.justCreated && (
        <div className="mb-4 flex items-center gap-2 rounded-lg bg-success-soft text-success px-4 py-2.5"><CheckCircle2 className="h-4 w-4" />{inv.invoice_type === 'retailer' ? 'Retailer invoice saved.' : 'Invoice saved and stock deducted.'}
          <Link to="/billing/new" className="ml-auto font-medium underline">Create another</Link></div>)}
      <div className="overflow-x-auto pb-4"><div className="card shadow-pop w-fit mx-auto">
        {inv.invoice_type === 'retailer'
          ? <RetailerInvoicePrint ref={ref} invoice={inv} />
          : <InvoicePrint ref={ref} invoice={inv} />}
      </div></div>
      <ConfirmDialog open={cancelOpen} danger busy={cancelBusy} title="Cancel this invoice?" confirmLabel="Cancel invoice"
        onCancel={() => setCancelOpen(false)} onConfirm={cancel}
        message={inv.invoice_type === 'retailer'
          ? 'The invoice will remain in your records as cancelled and can no longer be edited.'
          : 'This cancels the invoice, restores sold stock and voids its recorded payments. The invoice remains in your records.'} />
    </>
  );
}
