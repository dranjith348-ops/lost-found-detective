import { db } from './supabase';
import { DEFAULT_WEIGHTS, ReportLike, topMatches, Weights } from './scoring';
import { explainMatch, generateQuestions } from './gemini';

async function settings(): Promise<{ threshold: number; weights: Weights }> {
  const { data } = await db().from('app_settings').select('key, value');
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return {
    threshold: Number(map.match_threshold ?? 40),
    weights: { ...DEFAULT_WEIGHTS, ...(map.weights ?? {}) },
  };
}

/**
 * Agentic workflow, triggered whenever a report is created:
 * 1. compare against open reports of the opposite type
 * 2. keep the top 3 above the threshold
 * 3. explain with Gemini and persist
 * 4. generate verification questions and notify both owners
 */
export async function runMatching(reportId: string) {
  const { data: source } = await db().from('reports').select('*').eq('id', reportId).single();
  if (!source) return [];

  const opposite = source.type === 'lost' ? 'found' : 'lost';
  const { data: candidates } = await db()
    .from('reports').select('*').eq('type', opposite).eq('status', 'open').neq('id', source.id);

  const { threshold, weights } = await settings();
  const top = topMatches(source as ReportLike, (candidates ?? []) as ReportLike[], threshold, weights, 3);
  const saved = [];

  for (const { candidate, result } of top) {
    const lost = (source.type === 'lost' ? source : candidate) as ReportLike & { owner_id: string };
    const found = (source.type === 'found' ? source : candidate) as ReportLike & { owner_id: string };
    const explanation = await explainMatch(lost, found, result);

    const { data: match, error } = await db().from('matches').upsert(
      {
        lost_report_id: lost.id,
        found_report_id: found.id,
        score: result.total,
        breakdown: { ...result.breakdown, timeCompatible: result.timeCompatible, location: result.locationNote },
        matching_attributes: result.matching,
        conflicting_details: result.conflicts,
        explanation,
      },
      { onConflict: 'lost_report_id,found_report_id', ignoreDuplicates: true },
    ).select().maybeSingle();
    if (error || !match) continue; // already existed or failed

    const { data: priv } = await db()
      .from('report_private_details').select('details').eq('report_id', found.id).maybeSingle();
    const questions = await generateQuestions(found, priv?.details ?? null);
    await db().from('verification_questions').insert(questions.map((q) => ({ match_id: match.id, question: q })));

    await db().from('notifications').insert([
      { user_id: lost.owner_id, match_id: match.id,
        message: `Possible match (${result.total}%) for "${lost.title}". Answer the verification questions to continue.` },
      { user_id: found.owner_id, match_id: match.id,
        message: `Someone may own the item you found: "${found.title}". Staff will coordinate once ownership is verified.` },
    ]);
    saved.push(match);
  }
  return saved;
}
