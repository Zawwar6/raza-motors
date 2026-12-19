import { NavLink } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import { NAV } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';

export default function Sidebar({ open, onClose }) {
  const { logout } = useAuth();
  return (
    <>
      {open && <div className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 w-60 bg-white border-r border-line flex flex-col transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-16 px-4 flex items-center justify-between border-b border-line">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="" className="h-8 w-8" />
            <div className="leading-tight"><p className="font-semibold tracking-tight">Raza Motors</p><p className="text-[11px] text-ink-muted">Spare parts management</p></div>
          </div>
          <button className="btn-icon lg:hidden" onClick={onClose} aria-label="Close menu"><X className="h-4 w-4" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onClose}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 h-9 text-sm font-medium transition-colors ${isActive ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:bg-slate-50 hover:text-ink'}`}>
              <Icon className="h-[18px] w-[18px]" />{label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-line">
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 h-9 text-sm font-medium text-ink-muted hover:bg-danger-soft hover:text-danger">
            <LogOut className="h-[18px] w-[18px]" /> Logout
          </button>
        </div>
      </aside>
    </>
  );
}
