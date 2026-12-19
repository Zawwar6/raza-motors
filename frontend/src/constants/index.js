import { LayoutDashboard, Boxes, Package, Users, Warehouse, ShoppingCart, ReceiptText, UserRound, Truck, Wallet, BarChart3, Settings, FileSpreadsheet } from 'lucide-react';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/import', label: 'Excel import', icon: FileSpreadsheet },
  { to: '/partners', label: 'Partners', icon: Users },
  { to: '/godowns', label: 'Godowns', icon: Warehouse },
  { to: '/sales', label: 'Sales', icon: ShoppingCart },
  { to: '/billing', label: 'Billing', icon: ReceiptText },
  { to: '/customers', label: 'Customers', icon: UserRound },
  { to: '/vendors', label: 'Vendors', icon: Truck },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'prev_month', label: 'Previous month' },
  { value: 'custom', label: 'Custom range' },
];

export const CHART_COLORS = ['#2563EB', '#16A34A', '#D97706', '#7C3AED', '#0891B2', '#DC2626', '#64748B'];
