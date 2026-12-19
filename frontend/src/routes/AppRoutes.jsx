import { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute.jsx';
import AppLayout from '../components/layout/AppLayout.jsx';
import LoginPage from '../features/auth/pages/LoginPage.jsx';
const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage.jsx'));
const InventoryPage = lazy(() => import('../features/inventory/pages/InventoryPage.jsx'));
const ProductsPage = lazy(() => import('../features/products/pages/ProductsPage.jsx'));
const ProductDetailPage = lazy(() => import('../features/products/pages/ProductDetailPage.jsx'));
const ExcelImportPage = lazy(() => import('../features/excel/pages/ExcelImportPage.jsx'));
const PartnersPage = lazy(() => import('../features/partners/pages/PartnersPage.jsx'));
const PartnerDetailPage = lazy(() => import('../features/partners/pages/PartnerDetailPage.jsx'));
const GodownsPage = lazy(() => import('../features/godowns/pages/GodownsPage.jsx'));
const SalesPage = lazy(() => import('../features/sales/pages/SalesPage.jsx'));
const SaleDetailPage = lazy(() => import('../features/sales/pages/SaleDetailPage.jsx'));
const BillingPage = lazy(() => import('../features/billing/pages/BillingPage.jsx'));
const NewInvoicePage = lazy(() => import('../features/billing/pages/NewInvoicePage.jsx'));
const EditRetailerInvoicePage = lazy(() => import('../features/billing/pages/EditRetailerInvoicePage.jsx'));
const InvoiceViewPage = lazy(() => import('../features/billing/pages/InvoiceViewPage.jsx'));
const CustomersPage = lazy(() => import('../features/customers/pages/CustomersPage.jsx'));
const CustomerDetailPage = lazy(() => import('../features/customers/pages/CustomerDetailPage.jsx'));
const VendorsPage = lazy(() => import('../features/vendors/pages/VendorsPage.jsx'));
const VendorDetailPage = lazy(() => import('../features/vendors/pages/VendorDetailPage.jsx'));
const ExpensesPage = lazy(() => import('../features/expenses/pages/ExpensesPage.jsx'));
const ReportsPage = lazy(() => import('../features/reports/pages/ReportsPage.jsx'));
const SettingsPage = lazy(() => import('../features/settings/pages/SettingsPage.jsx'));

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/:id" element={<ProductDetailPage />} />
          <Route path="import" element={<ExcelImportPage />} />
          <Route path="partners" element={<PartnersPage />} />
          <Route path="partners/:id" element={<PartnerDetailPage />} />
          <Route path="godowns" element={<GodownsPage />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="sales/:id" element={<SaleDetailPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="billing/new" element={<NewInvoicePage />} />
          <Route path="billing/:id/edit" element={<EditRetailerInvoicePage />} />
          <Route path="billing/:id" element={<InvoiceViewPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="customers/:id" element={<CustomerDetailPage />} />
          <Route path="vendors" element={<VendorsPage />} />
          <Route path="vendors/:id" element={<VendorDetailPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
