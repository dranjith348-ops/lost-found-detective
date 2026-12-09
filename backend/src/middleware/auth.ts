import { NextFunction, Request, Response } from 'express';
import { db } from '../services/supabase';

export type Role = 'student' | 'staff' | 'admin';
export interface AuthedRequest extends Request {
  user?: { id: string; role: Role; fullName: string };
}

/** Verifies the Supabase JWT and loads the role from the database (never from the client). */
export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer /i, '');
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: 'Invalid or expired session' });

  const { data: profile } = await db()
    .from('profiles').select('role, full_name').eq('id', data.user.id).single();
  if (!profile) return res.status(403).json({ error: 'Profile not found' });

  req.user = { id: data.user.id, role: profile.role as Role, fullName: profile.full_name };
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: AuthedRequest, res: Response, next: NextFunction) =>
    req.user && roles.includes(req.user.role)
      ? next()
      : res.status(403).json({ error: 'You do not have permission to do that' });
