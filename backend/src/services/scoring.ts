// Transparent, deterministic scoring. Gemini supplies attributes/explanations;
// the final score is computed here so it can be audited and tested.

export type Category =
  | 'wallet' | 'phone' | 'laptop' | 'id_card' | 'bag'
  | 'book' | 'keys' | 'watch' | 'earbuds' | 'other';

export interface ReportLike {
  id: string;
  type: 'lost' | 'found';
  title: string;
  category: Category;
  description: string;
  color?: string | null;
  brand?: string | null;
  distinguishing?: string | null;
  campus_location: string;
  occurred_at: string; // ISO
  image_attributes?: { colors?: string[]; brand?: string; keywords?: string[] } | null;
}

export interface Weights {
  image: number; description: number; attributes: number; time: number; location: number;
}

export const DEFAULT_WEIGHTS: Weights = {
  image: 0.25, description: 0.25, attributes: 0.2, time: 0.15, location: 0.15,
};

// Campus zones: locations in the same zone are "near"; adjacent zones are "close".
export const ZONES: Record<string, { zone: string; adjacent: string[] }> = {
  'Main Library': { zone: 'academic', adjacent: ['academic', 'admin'] },
  'Engineering Block': { zone: 'academic', adjacent: ['academic', 'labs'] },
  'Science Labs': { zone: 'labs', adjacent: ['academic', 'labs'] },
  'Student Center': { zone: 'social', adjacent: ['social', 'food'] },
  'Cafeteria': { zone: 'food', adjacent: ['social', 'food'] },
  'Sports Complex': { zone: 'sports', adjacent: ['sports', 'hostel'] },
  'Hostel Block A': { zone: 'hostel', adjacent: ['hostel', 'sports'] },
  'Admin Building': { zone: 'admin', adjacent: ['admin', 'academic'] },
  'Main Gate': { zone: 'gate', adjacent: ['gate', 'admin'] },
};

const clamp = (n: number) => Math.max(0, Math.min(100, n));
const norm = (s?: string | null) => (s ?? '').toLowerCase().trim();
const tokens = (s: string) =>
  new Set(norm(s).split(/[^a-z0-9]+/).filter((t) => t.length > 2 && !STOP.has(t)));
const STOP = new Set(['the', 'and', 'with', 'has', 'have', 'for', 'was', 'are', 'its', 'from', 'that', 'this', 'near', 'left']);

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  a.forEach((t) => b.has(t) && inter++);
  return inter / (a.size + b.size - inter);
}

export function descriptionScore(a: ReportLike, b: ReportLike): number {
  const ta = tokens(`${a.title} ${a.description} ${a.distinguishing ?? ''}`);
  const tb = tokens(`${b.title} ${b.description} ${b.distinguishing ?? ''}`);
  // Jaccard is harsh on short texts; scale so ~0.35 overlap ≈ strong match.
  return clamp((jaccard(ta, tb) / 0.35) * 100);
}

export function timeScore(lost: ReportLike, found: ReportLike): { score: number; compatible: boolean } {
  const diffH = (new Date(found.occurred_at).getTime() - new Date(lost.occurred_at).getTime()) / 36e5;
  // An item cannot be found before it was lost (small tolerance for approximate times).
  if (diffH < -6) return { score: 0, compatible: false };
  const hours = Math.max(0, diffH);
  // Exponential decay with a ~72h half-life.
  return { score: clamp(100 * Math.pow(0.5, hours / 72)), compatible: true };
}

export function locationScore(a: string, b: string): number {
  if (norm(a) === norm(b)) return 100;
  const za = ZONES[a], zb = ZONES[b];
  if (!za || !zb) return 25;
  if (za.zone === zb.zone) return 80;
  if (za.adjacent.includes(zb.zone)) return 55;
  return 15;
}

export function attributeScore(a: ReportLike, b: ReportLike): {
  score: number; matching: string[]; conflicts: string[];
} {
  const matching: string[] = [];
  const conflicts: string[] = [];
  let points = 0, max = 0;

  max += 40;
  if (a.category === b.category) { points += 40; matching.push(`Category: ${a.category}`); }
  else conflicts.push(`Category differs (${a.category} vs ${b.category})`);

  const colorA = norm(a.color) || norm(a.image_attributes?.colors?.[0]);
  const colorB = norm(b.color) || norm(b.image_attributes?.colors?.[0]);
  if (colorA && colorB) {
    max += 30;
    if (colorA === colorB) { points += 30; matching.push(`Color: ${colorA}`); }
    else conflicts.push(`Color differs (${colorA} vs ${colorB})`);
  }

  const brandA = norm(a.brand) || norm(a.image_attributes?.brand);
  const brandB = norm(b.brand) || norm(b.image_attributes?.brand);
  if (brandA && brandB) {
    max += 30;
    if (brandA === brandB) { points += 30; matching.push(`Brand: ${brandA}`); }
    else conflicts.push(`Brand differs (${brandA} vs ${brandB})`);
  }

  const dA = tokens(a.distinguishing ?? ''), dB = tokens(b.distinguishing ?? '');
  const shared = [...dA].filter((t) => dB.has(t));
  if (shared.length) matching.push(`Shared distinguishing features: ${shared.slice(0, 4).join(', ')}`);

  return { score: max ? clamp((points / max) * 100) : 0, matching, conflicts };
}

/** Image similarity from Gemini-extracted attributes (keywords + colors). */
export function imageScore(a: ReportLike, b: ReportLike): number | null {
  const ia = a.image_attributes, ib = b.image_attributes;
  if (!ia || !ib) return null; // signal unavailable → weights are renormalised
  const kw = jaccard(new Set((ia.keywords ?? []).map(norm)), new Set((ib.keywords ?? []).map(norm)));
  const ca = new Set((ia.colors ?? []).map(norm)), cb = new Set((ib.colors ?? []).map(norm));
  const col = jaccard(ca, cb);
  return clamp((kw * 0.6 + col * 0.4) * 100 / 0.6);
}

export interface ScoreResult {
  total: number;
  breakdown: { image: number | null; description: number; attributes: number; time: number; location: number };
  matching: string[];
  conflicts: string[];
  timeCompatible: boolean;
  locationNote: string;
}

export function scorePair(lost: ReportLike, found: ReportLike, weights: Weights = DEFAULT_WEIGHTS): ScoreResult {
  if (lost.type !== 'lost' || found.type !== 'found') throw new Error('Only lost↔found pairs can be scored');
  if (lost.id === found.id) throw new Error('A report cannot match itself');

  const attrs = attributeScore(lost, found);
  const t = timeScore(lost, found);
  const breakdown = {
    image: imageScore(lost, found),
    description: descriptionScore(lost, found),
    attributes: attrs.score,
    time: t.score,
    location: locationScore(lost.campus_location, found.campus_location),
  };

  // Renormalise weights if the image signal is missing.
  const active = (Object.keys(breakdown) as (keyof typeof breakdown)[]).filter((k) => breakdown[k] !== null);
  const wsum = active.reduce((s, k) => s + weights[k], 0);
  let total = active.reduce((s, k) => s + (breakdown[k] as number) * (weights[k] / wsum), 0);
  if (!t.compatible) total = Math.min(total, 20); // impossible timeline caps the score
  if (lost.category !== found.category) total = Math.min(total, 35);

  const conflicts = [...attrs.conflicts];
  if (!t.compatible) conflicts.push('Item was reported found before it was lost');
  const locationNote =
    lost.campus_location === found.campus_location
      ? `Same location (${found.campus_location})`
      : `Lost near ${lost.campus_location}, found at ${found.campus_location}`;

  return {
    total: Math.round(total * 10) / 10,
    breakdown,
    matching: attrs.matching,
    conflicts,
    timeCompatible: t.compatible,
    locationNote,
  };
}

export function topMatches<T extends ReportLike>(
  source: ReportLike, candidates: T[], threshold: number, weights = DEFAULT_WEIGHTS, limit = 3,
) {
  const pool = candidates.filter((c) => c.type !== source.type && c.id !== source.id);
  return pool
    .map((c) => {
      const lost = source.type === 'lost' ? source : c;
      const found = source.type === 'found' ? source : c;
      return { candidate: c, result: scorePair(lost, found, weights) };
    })
    .filter((m) => m.result.total >= threshold)
    .sort((a, b) => b.result.total - a.result.total)
    .slice(0, limit);
}
