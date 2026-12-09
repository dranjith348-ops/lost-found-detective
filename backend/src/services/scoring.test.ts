import { locationScore, scorePair, timeScore, topMatches, ReportLike } from './scoring';

const base = (o: Partial<ReportLike>): ReportLike => ({
  id: 'x', type: 'lost', title: 'Black leather wallet', category: 'wallet',
  description: 'Black leather wallet with a silver clasp and torn corner',
  color: 'black', brand: 'Fossil', distinguishing: 'silver clasp torn corner',
  campus_location: 'Main Library', occurred_at: '2026-12-01T10:00:00Z', ...o,
});

const lost = base({ id: 'L1' });
const goodFound = base({ id: 'F1', type: 'found', occurred_at: '2026-12-01T15:00:00Z' });
const wrongCategory = base({ id: 'F2', type: 'found', category: 'phone', title: 'Phone', description: 'Blue phone cracked screen', color: 'blue', brand: 'Apple', distinguishing: 'cracked screen', campus_location: 'Sports Complex' });

describe('scoring', () => {
  it('scores a strong match highly', () => {
    expect(scorePair(lost, goodFound).total).toBeGreaterThan(75);
  });
  it('lists matching attributes and conflicts', () => {
    const r = scorePair(lost, wrongCategory);
    expect(r.conflicts.some((c) => c.includes('Category'))).toBe(true);
    expect(r.total).toBeLessThanOrEqual(35);
  });
  it('refuses lost↔lost, found↔found and self matches', () => {
    expect(() => scorePair(lost, base({ id: 'L2' }))).toThrow();
    expect(() => scorePair(base({ id: 'F9', type: 'found' }), goodFound)).toThrow();
    expect(() => scorePair(lost, { ...goodFound, id: 'L1' })).toThrow();
  });
  it('penalises found-before-lost timelines', () => {
    const early = base({ id: 'F3', type: 'found', occurred_at: '2026-11-20T10:00:00Z' });
    expect(timeScore(lost, early).compatible).toBe(false);
    expect(scorePair(lost, early).total).toBeLessThanOrEqual(20);
  });
  it('rates locations by proximity', () => {
    expect(locationScore('Main Library', 'Main Library')).toBe(100);
    expect(locationScore('Main Library', 'Engineering Block')).toBe(80);
    expect(locationScore('Main Library', 'Sports Complex')).toBe(15);
  });
  it('returns at most 3 results above the threshold, best first', () => {
    const pool = [goodFound, wrongCategory, ...[3, 4, 5, 6].map((i) => base({ id: `F${i + 10}`, type: 'found', occurred_at: '2026-12-02T10:00:00Z' }))];
    const top = topMatches(lost, pool, 40);
    expect(top.length).toBe(3);
    expect(top[0].result.total).toBeGreaterThanOrEqual(top[1].result.total);
    expect(top.every((m) => m.candidate.type === 'found')).toBe(true);
  });
  it('respects a configurable threshold', () => {
    expect(topMatches(lost, [wrongCategory], 90)).toHaveLength(0);
  });
});
