import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import SalesList from '../components/SalesList.jsx';

export default function SalesPage() {
  const nav = useNavigate();
  return (
    <>
      <PageHeader title="Sales" description="All sales with payment status. Open a sale to see partner stock sources, cost, profit, payments and to cancel it."
        actions={<Link to="/billing/new?type=seller" className="btn-primary"><Plus className="h-4 w-4" />New sale</Link>} />
      <SalesList onOpen={(r) => nav(`/sales/${r.id}`)} />
    </>
  );
}
