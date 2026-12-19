import { Suspense, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';
import PageContainer from './PageContainer.jsx';
import LoadingSpinner from '../common/LoadingSpinner.jsx';

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-full">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="lg:pl-60 min-h-full flex flex-col">
        <Header onMenu={() => setOpen(true)} />
        <main className="flex-1 p-4 sm:p-6"><PageContainer><Suspense fallback={<LoadingSpinner />}><Outlet /></Suspense></PageContainer></main>
      </div>
    </div>
  );
}
