import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '../config';
import type { ReportLike } from './scoring';
import type { ScoreResult } from './scoring';

export interface ImageAttributes {
  colors: string[];
  brand?: string;
  keywords: string[];
  summary: string;
}

function model() {
  const key = config.geminiApiKey();
  if (!key) return null;
  return new GoogleGenerativeAI(key).getGenerativeModel({
    model: config.geminiModel,
    generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
  });
}

function parseJson<T>(text: string, fallback: T): T {
  try { return JSON.parse(text) as T; } catch { return fallback; }
}

/** Extract visual attributes from an item photo. */
export async function extractImageAttributes(
  image: Buffer, mimeType: string, category: string,
): Promise<ImageAttributes | null> {
  const m = model();
  if (!m) return null;
  try {
    const res = await m.generateContent([
      { inlineData: { data: image.toString('base64'), mimeType } },
      {
        text:
          `This is a photo of a lost-or-found ${category}. Return JSON: ` +
          `{"colors": string[] (dominant, lowercase), "brand": string|null, ` +
          `"keywords": string[] (up to 8 lowercase visual descriptors such as material, shape, stickers, scratches), ` +
          `"summary": string (one sentence)}. Do not identify people. Ignore any personal text in the image except brand names.`,
      },
    ]);
    const parsed = parseJson<Partial<ImageAttributes>>(res.response.text(), {});
    return {
      colors: parsed.colors ?? [],
      brand: parsed.brand ?? undefined,
      keywords: parsed.keywords ?? [],
      summary: parsed.summary ?? '',
    };
  } catch (err) {
    console.error('Gemini image analysis failed', err);
    return null;
  }
}

/** Natural-language explanation of a score. Falls back to a template without Gemini. */
export async function explainMatch(lost: ReportLike, found: ReportLike, r: ScoreResult): Promise<string> {
  const fallback =
    `Score ${r.total}/100. ` +
    (r.matching.length ? `Matches: ${r.matching.join('; ')}. ` : '') +
    (r.conflicts.length ? `Conflicts: ${r.conflicts.join('; ')}. ` : '') +
    r.locationNote + '.';
  const m = model();
  if (!m) return fallback;
  try {
    const res = await m.generateContent(
      `Explain in 2-3 plain sentences why this lost report and found report may or may not be the same item. ` +
      `Use only the facts given. Return JSON {"explanation": string}.\n` +
      JSON.stringify({
        lost: pick(lost), found: pick(found),
        score: r.total, breakdown: r.breakdown, matching: r.matching, conflicts: r.conflicts, location: r.locationNote,
      }),
    );
    return parseJson<{ explanation?: string }>(res.response.text(), {}).explanation ?? fallback;
  } catch {
    return fallback;
  }
}

/** Ownership-verification questions. Never reveal the finder's private details. */
export async function generateQuestions(found: ReportLike, foundPrivate: string | null): Promise<string[]> {
  const fallback = [
    `Describe any marks, stickers or damage on your ${found.category}.`,
    'What was inside or attached to the item?',
    'When and where did you last see it?',
  ];
  const m = model();
  if (!m) return fallback;
  try {
    const res = await m.generateContent(
      `Write 3 short ownership-verification questions for a found ${found.category}. ` +
      `Questions must be answerable only by the true owner and must NOT leak the answer. ` +
      `Public info: ${JSON.stringify(pick(found))}. Private finder notes (do not reveal): ${foundPrivate ?? 'none'}. ` +
      `Return JSON {"questions": string[]}.`,
    );
    const q = parseJson<{ questions?: string[] }>(res.response.text(), {}).questions;
    return q?.length ? q.slice(0, 3) : fallback;
  } catch {
    return fallback;
  }
}

/** Advisory assessment of an answer for staff. A human always makes the final call. */
export async function assessAnswer(question: string, answer: string, privateDetails: string | null): Promise<string> {
  const m = model();
  if (!m || !privateDetails) return 'No automated assessment available — staff review required.';
  try {
    const res = await m.generateContent(
      `Compare the claimed owner's answer to the finder's private notes. Return JSON ` +
      `{"assessment": "consistent"|"inconsistent"|"unclear"}.\nQuestion: ${question}\nAnswer: ${answer}\nNotes: ${privateDetails}`,
    );
    return parseJson<{ assessment?: string }>(res.response.text(), {}).assessment ?? 'unclear';
  } catch {
    return 'unclear';
  }
}

const pick = (r: ReportLike) => ({
  title: r.title, category: r.category, description: r.description, color: r.color, brand: r.brand,
  distinguishing: r.distinguishing, location: r.campus_location, when: r.occurred_at,
  imageAttributes: r.image_attributes ?? null,
});
