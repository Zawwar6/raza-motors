import { useParams } from 'react-router-dom';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { getInvoice } from '../services/billingService.js';
import RetailerInvoiceForm from '../components/RetailerInvoiceForm.jsx';

export default function EditRetailerInvoicePage() {
  const { id } = useParams();
  const { data: invoice, loading, error, reload } = useFetch(() => getInvoice(id), [id]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !invoice) return <LoadingSpinner />;
  if (invoice.invoice_type !== 'retailer') return <ErrorState message="Only retailer invoices can be edited." />;
  if (invoice.status !== 'completed') return <ErrorState message="Cancelled retailer invoices cannot be edited." />;
  return <RetailerInvoiceForm invoice={invoice} />;
}
