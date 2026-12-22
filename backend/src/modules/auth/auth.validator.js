import { z } from 'zod';
export const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });
export const refreshSchema = z.object({ refreshToken: z.string().min(10) });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});
export const profileSchema = z.object({ fullName: z.string().trim().min(1).max(100) });
export const createUserSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  fullName: z.string().trim().min(1).max(100),
  role: z.enum(['admin', 'operator']).default('operator'),
  workspace: z.enum(['shop', 'godown']),
});
export const updateUserWorkspaceSchema = z.object({
  workspace: z.enum(['shop', 'godown']),
});
