import { useState } from 'react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import ShopSettings from '../components/ShopSettings.jsx';
import AccountSettings from '../components/AccountSettings.jsx';
import PartnerSettings from '../components/PartnerSettings.jsx';
import UsersSettings from '../components/UsersSettings.jsx';
import ActivityLog from '../components/ActivityLog.jsx';

export default function SettingsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('shop');
  const tabs = [{ value: 'shop', label: 'Shop & invoice' }, { value: 'partners', label: 'Partners' }, { value: 'account', label: 'My account' },
    ...(user?.role === 'admin' ? [{ value: 'users', label: 'Users' }] : []), { value: 'activity', label: 'Activity log' }];
  return (
    <>
      <PageHeader title="Settings" description="Shop details printed on invoices, payment methods, partners, your account and the audit trail." />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={tabs} /></div>
      {tab === 'shop' && <ShopSettings isAdmin={user?.role === 'admin'} />}
      {tab === 'partners' && <PartnerSettings />}
      {tab === 'account' && <AccountSettings />}
      {tab === 'users' && <UsersSettings />}
      {tab === 'activity' && <ActivityLog />}
    </>
  );
}
