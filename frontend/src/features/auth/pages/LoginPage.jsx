import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext.jsx';
import { errorMessage, get } from '../../../lib/api.js';
import { FormField } from '../../../components/common/FormField.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { AlertTriangle } from 'lucide-react';

const schema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });

export default function LoginPage() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema) });
  const { data: health } = useFetch(() => get('/health'), []);
  if (user) return <Navigate to={loc.state?.from || '/'} replace />;

  const submit = async ({ email, password }) => {
    setBusy(true);
    try { await login(email, password); nav(loc.state?.from || '/', { replace: true }); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const missing = health?.missing || [];
  return (
    <div className="min-h-screen grid lg:grid-cols-[1fr_480px] bg-page">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-white border-r border-line">
        <div className="flex items-center gap-3"><img src="/logo.svg" alt="" className="h-10 w-10" /><span className="text-lg font-semibold tracking-tight">Raza Motors</span></div>
        <div>
          <h2 className="text-3xl font-semibold tracking-tight leading-tight max-w-md">Every part, every partner, every rupee — in one place.</h2>
          <p className="text-ink-muted mt-3 max-w-md">Partner-wise stock, godown tracking, billing with automatic stock deduction, and reports built on your real numbers.</p>
        </div>
        <p className="text-xs text-ink-faint">Automobile spare parts · Operator console</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={handleSubmit(submit)} className="w-full max-w-sm card card-pad space-y-4" noValidate>
          <div><h1 className="text-xl font-semibold tracking-tight">Sign in</h1><p className="text-ink-muted mt-1">Use the operator account created in Supabase.</p></div>
          {missing.length > 0 && (
            <div className="flex gap-2 rounded-lg bg-warning-soft text-warning p-3 text-[13px]">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>The server is not fully configured. Missing: <b>{missing.join(', ')}</b>. See the README.</span>
            </div>
          )}
          <FormField label="Email" error={errors.email?.message}><input className="input" type="email" autoComplete="username" autoFocus {...register('email')} /></FormField>
          <FormField label="Password" error={errors.password?.message}><input className="input" type="password" autoComplete="current-password" {...register('password')} /></FormField>
          <button className="btn-primary w-full h-10" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  );
}
