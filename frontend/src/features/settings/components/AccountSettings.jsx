import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { FormField } from '../../../components/common/FormField.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import { post, put, errorMessage } from '../../../lib/api.js';

const profileSchema = z.object({ fullName: z.string().trim().min(1, 'Enter your name') });
const pwSchema = z.object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: z.string().min(8, 'At least 8 characters'), confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export default function AccountSettings() {
  const { user, setUser } = useAuth();
  const p = useForm({ resolver: zodResolver(profileSchema), defaultValues: { fullName: user?.fullName || '' } });
  const w = useForm({ resolver: zodResolver(pwSchema) });
  const saveProfile = async (v) => { try { const r = await put('/auth/profile', v); setUser({ ...user, fullName: r.data.user.fullName }); toast.success('Profile updated'); } catch (e) { toast.error(errorMessage(e)); } };
  const savePw = async (v) => { try { await post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword }); toast.success('Password changed'); w.reset(); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <form onSubmit={p.handleSubmit(saveProfile)} className="card card-pad space-y-4" noValidate>
        <h3 className="font-semibold">Profile</h3>
        <FormField label="Email"><input className="input" value={user?.email || ''} disabled /></FormField>
        <FormField label="Role"><input className="input capitalize" value={user?.role || ''} disabled /></FormField>
        <FormField label="Full name" error={p.formState.errors.fullName?.message}><input className="input" {...p.register('fullName')} /></FormField>
        <button className="btn-primary" disabled={p.formState.isSubmitting}>Save profile</button>
      </form>
      <form onSubmit={w.handleSubmit(savePw)} className="card card-pad space-y-4" noValidate>
        <h3 className="font-semibold">Change password</h3>
        <FormField label="Current password" error={w.formState.errors.currentPassword?.message}><input type="password" autoComplete="current-password" className="input" {...w.register('currentPassword')} /></FormField>
        <FormField label="New password" error={w.formState.errors.newPassword?.message}><input type="password" autoComplete="new-password" className="input" {...w.register('newPassword')} /></FormField>
        <FormField label="Confirm new password" error={w.formState.errors.confirm?.message}><input type="password" autoComplete="new-password" className="input" {...w.register('confirm')} /></FormField>
        <button className="btn-primary" disabled={w.formState.isSubmitting}>Change password</button>
      </form>
    </div>
  );
}
