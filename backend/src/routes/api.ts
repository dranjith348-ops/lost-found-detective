import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../services/supabase';
import { AuthedRequest, requireAuth, requireRole } from '../middleware/auth';
import { assessAnswer, extractImageAttributes } from '../services/gemini';
import { runMatching } from '../services/matcher';
import { config } from '../config';

export const api = Router();
const upload = multer({ limits: { fileSize: 5 * 1024 * 1024 }, storage: multer.memoryStorage() });

const CATEGORIES = ['wallet','phone','laptop','id_card','bag','book','keys','watch','earbuds','other'] as const;
const reportSchema = z.object({
  type: z.enum(['lost', 'found']),
  title: z.string().min(3).max(120),
  category: z.enum(CATEGORIES),
  description: z.string().min(10).max(2000),
  color: z.string().max(40).optional(),
  brand: z.string().max(60).optional(),
  distinguishing: z.string().max(500).optional(),
  campus_location: z.string().min(2).max(80),
  occurred_at: z.string().datetime(),
  private_details: z.string().max(1000).optional(),
});

const PUBLIC_COLUMNS =
  'id,type,title,category,description,color,brand,distinguishing,campus_location,occurred_at,image_path,status,created_at';

async function withImageUrls<T extends { image_path?: string | null }>(rows: T[]) {
  return Promise.all(rows.map(async (r) => {
    if (!r.image_path) return { ...r, image_url: null };
    const { data } = await db().storage.from('item-images').createSignedUrl(r.image_path, 3600);
    return { ...r, image_url: data?.signedUrl ?? null };
  }));
}

// ---- Public landing data (no auth, no personal data) ----
api.get('/public/stats', async (_req, res) => {
  if (config.demoMode) {
    return res.json({ lost_reports: 3, found_reports: 2, recovered: 1, matches_suggested: 4 });
  }
  const { data } = await db().from('public_stats').select('*').single();
  res.json(data ?? { lost_reports: 0, found_reports: 0, recovered: 0, matches_suggested: 0 });
});
api.get('/public/recent', async (_req, res) => {
  if (config.demoMode) {
    return res.json([
      { id: 'demo-wallet', type: 'lost', title: 'Black leather wallet', category: 'wallet', campus_location: 'Central Library', occurred_at: '2026-12-07T10:30:00Z', image_url: '/demo-wallet.avif' },
      { id: 'demo-backpack', type: 'found', title: 'Blue backpack', category: 'bag', campus_location: 'Science Building', occurred_at: '2026-12-08T14:15:00Z', image_url: '/demo-backpack.jpeg' },
      { id: 'demo-earbuds', type: 'lost', title: 'Silver wireless earbuds', category: 'earbuds', campus_location: 'Student Cafeteria', occurred_at: '2026-12-09T09:00:00Z', image_url: '/demo-earbuds.jpeg' },
    ]);
  }
  const { data } = await db().from('reports')
    .select('id,type,title,category,campus_location,occurred_at,image_path')
    .order('created_at', { ascending: false }).limit(6);
  res.json(await withImageUrls(data ?? []));
});
api.get('/public/stories', async (_req, res) => {
  if (config.demoMode) {
    return res.json([
      { id: 'demo-story', title: 'Casio digital watch', category: 'watch', campus_location: 'Sports Complex' },
    ]);
  }
  const { data } = await db().from('reports')
    .select('id,title,category,campus_location').eq('status', 'returned').limit(3);
  res.json(data ?? []);
});

api.use(requireAuth);

api.get('/me', (req: AuthedRequest, res) => res.json(req.user));

// ---- Reports ----
api.post('/reports', upload.single('image'), async (req: AuthedRequest, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  const { private_details, ...fields } = parsed.data;
  let image_path: string | null = null;
  let image_attributes = null;

  if (req.file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype))
      return res.status(400).json({ error: 'Image must be JPEG, PNG or WebP' });
    image_path = `${req.user!.id}/${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const { error } = await db().storage.from('item-images')
      .upload(image_path, req.file.buffer, { contentType: req.file.mimetype });
    if (error) return res.status(500).json({ error: 'Image upload failed' });
    image_attributes = await extractImageAttributes(req.file.buffer, req.file.mimetype, fields.category);
  }

  const { data: report, error } = await db().from('reports')
    .insert({ ...fields, owner_id: req.user!.id, image_path, image_attributes })
    .select(PUBLIC_COLUMNS).single();
  if (error || !report) return res.status(500).json({ error: 'Could not save report' });

  if (private_details)
    await db().from('report_private_details').insert({ report_id: report.id, details: private_details });

  const matches = await runMatching(report.id); // run agent immediately
  res.status(201).json({ report, matchesFound: matches.length });
});

api.get('/reports', async (req: AuthedRequest, res) => {
  const { type, category, q, mine } = req.query as Record<string, string | undefined>;
  let query = db().from('reports').select(PUBLIC_COLUMNS).order('created_at', { ascending: false }).limit(60);
  if (type === 'lost' || type === 'found') query = query.eq('type', type);
  if (category) query = query.eq('category', category);
  if (mine === 'true') query = query.eq('owner_id', req.user!.id);
  if (q) query = query.ilike('title', `%${q.replace(/[%,]/g, '')}%`);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: 'Search failed' });
  res.json(await withImageUrls(data ?? []));
});

api.delete('/reports/:id', async (req: AuthedRequest, res) => {
  const { data: r } = await db().from('reports').select('owner_id').eq('id', req.params.id).single();
  if (!r) return res.status(404).json({ error: 'Not found' });
  if (r.owner_id !== req.user!.id && req.user!.role !== 'admin')
    return res.status(403).json({ error: 'Not allowed' });
  await db().from('reports').delete().eq('id', req.params.id);
  res.status(204).end();
});

// ---- Matches & verification ----
api.get('/matches', async (req: AuthedRequest, res) => {
  const isStaff = req.user!.role !== 'student';
  const { data: mine } = await db().from('reports').select('id').eq('owner_id', req.user!.id);
  const ids = (mine ?? []).map((r) => r.id);
  let q = db().from('matches')
    .select('*, lost:reports!matches_lost_report_id_fkey(id,title,category,campus_location,image_path,owner_id), found:reports!matches_found_report_id_fkey(id,title,category,campus_location,image_path,owner_id), verification_questions(id,question)')
    .order('score', { ascending: false });
  if (!isStaff) {
    if (!ids.length) return res.json([]);
    q = q.or(`lost_report_id.in.(${ids.join(',')}),found_report_id.in.(${ids.join(',')})`);
  }
  const { data, error } = await q;
  if (error) return res.status(500).json({ error: 'Could not load matches' });
  res.json(data);
});

api.post('/matches/:id/answers', async (req: AuthedRequest, res) => {
  const body = z.object({ answers: z.array(z.object({ question_id: z.string().uuid(), answer: z.string().min(1).max(500) })).min(1) })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: 'Invalid answers' });

  const { data: match } = await db().from('matches')
    .select('id, lost:reports!matches_lost_report_id_fkey(owner_id), found_report_id').eq('id', req.params.id).single();
  const lostOwner = (match?.lost as unknown as { owner_id: string } | undefined)?.owner_id;
  if (!match || lostOwner !== req.user!.id)
    return res.status(403).json({ error: 'Only the owner of the lost report can answer' });

  const { data: priv } = await db().from('report_private_details')
    .select('details').eq('report_id', match.found_report_id).maybeSingle();

  for (const a of body.data.answers) {
    const { data: q } = await db().from('verification_questions')
      .select('question').eq('id', a.question_id).eq('match_id', match.id).single();
    if (!q) continue;
    const ai_assessment = await assessAnswer(q.question, a.answer, priv?.details ?? null);
    await db().from('verification_answers')
      .upsert({ question_id: a.question_id, answerer_id: req.user!.id, answer: a.answer, ai_assessment });
  }
  await db().from('matches').update({ status: 'verification_pending' }).eq('id', match.id);
  res.json({ ok: true });
});

// ---- Staff ----
api.get('/staff/verifications', requireRole('staff', 'admin'), async (_req, res) => {
  const { data } = await db().from('matches')
    .select('*, verification_questions(id, question, verification_answers(answer, ai_assessment))')
    .in('status', ['verification_pending', 'approved']);
  res.json(data ?? []);
});

api.post('/staff/matches/:id/decision', requireRole('staff', 'admin'), async (req: AuthedRequest, res) => {
  const body = z.object({ decision: z.enum(['approved', 'rejected', 'handed_over']) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: 'Invalid decision' });
  const { data: m } = await db().from('matches')
    .update({ status: body.data.decision }).eq('id', req.params.id).select().single();
  if (!m) return res.status(404).json({ error: 'Not found' });

  const reportStatus = { approved: 'approved', handed_over: 'returned', rejected: 'open' }[body.data.decision];
  await db().from('reports').update({ status: reportStatus }).in('id', [m.lost_report_id, m.found_report_id]);

  const { data: owners } = await db().from('reports').select('owner_id').in('id', [m.lost_report_id, m.found_report_id]);
  const msg = {
    approved: 'Ownership approved. Staff will contact you to arrange the handover.',
    rejected: 'This match was not approved. We will keep looking.',
    handed_over: 'Item handed over. Recovery complete!',
  }[body.data.decision];
  await db().from('notifications').insert((owners ?? []).map((o) => ({ user_id: o.owner_id, match_id: m.id, message: msg })));
  res.json(m);
});

// ---- Notifications ----
api.get('/notifications', async (req: AuthedRequest, res) => {
  const { data } = await db().from('notifications').select('*')
    .eq('user_id', req.user!.id).order('created_at', { ascending: false }).limit(30);
  res.json(data ?? []);
});
api.post('/notifications/read', async (req: AuthedRequest, res) => {
  await db().from('notifications').update({ read: true }).eq('user_id', req.user!.id);
  res.status(204).end();
});

// ---- Admin ----
api.get('/admin/users', requireRole('admin'), async (_req, res) => {
  const { data } = await db().from('profiles').select('id, full_name, role, is_demo, created_at');
  res.json(data ?? []);
});
api.patch('/admin/users/:id/role', requireRole('admin'), async (req, res) => {
  const body = z.object({ role: z.enum(['student', 'staff', 'admin']) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: 'Invalid role' });
  await db().from('profiles').update({ role: body.data.role }).eq('id', req.params.id);
  res.status(204).end();
});
api.get('/admin/settings', requireRole('admin'), async (_req, res) => {
  const { data } = await db().from('app_settings').select('*');
  res.json(data ?? []);
});
api.put('/admin/settings/match_threshold', requireRole('admin'), async (req, res) => {
  const body = z.object({ value: z.number().min(0).max(100) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: 'Threshold must be 0–100' });
  await db().from('app_settings').upsert({ key: 'match_threshold', value: body.data.value });
  res.status(204).end();
});
api.post('/admin/rematch', requireRole('admin', 'staff'), async (_req, res) => {
  const { data } = await db().from('reports').select('id').eq('status', 'open');
  let n = 0;
  for (const r of data ?? []) n += (await runMatching(r.id)).length;
  res.json({ newMatches: n });
});
