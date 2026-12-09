import { supabase } from './supabase';

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');

  const res = await fetch(`/api${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? 'Request failed', res.status);
  return body as T;
}

export interface Report {
  id: string; type: 'lost' | 'found'; title: string; category: string; description: string;
  color?: string; brand?: string; distinguishing?: string; campus_location: string;
  occurred_at: string; status: string; image_url?: string | null; created_at: string;
}
export interface Match {
  id: string; score: number; status: string; explanation: string;
  matching_attributes: string[]; conflicting_details: string[];
  breakdown: Record<string, number | string | boolean | null>;
  lost: { id: string; title: string; campus_location: string; owner_id: string };
  found: { id: string; title: string; campus_location: string };
  verification_questions: { id: string; question: string }[];
}
