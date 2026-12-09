import { useCallback, useEffect, useState } from 'react';
import { api, type Match } from '../lib/api';
import { Badge, Button, Card, EmptyState, ErrorMessage, Spinner } from '../components/ui';
import { useToast } from '../components/Toast';

interface Row extends Match {
  verification_questions: { id: string; question: string; verification_answers: { answer: string; ai_assessment: string | null }[] }[];
}

export default function Staff() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    api<Row[]>('/staff/verifications').then(setRows).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const decide = async (id: string, decision: 'approved' | 'rejected' | 'handed_over') => {
    setBusy(id + decision);
    try {
      await api(`/staff/matches/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision }) });
      toast('success', decision === 'handed_over' ? 'Marked as handed over.' : `Match ${decision}.`);
      load();
    } catch (e) { toast('error', e instanceof Error ? e.message : 'Failed'); }
    finally { setBusy(''); }
  };

  if (error) return <div className="mx-auto max-w-3xl p-8"><ErrorMessage message={error} /></div>;
  if (!rows) return <Spinner />;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">Verification queue</h1>
      <p className="text-slate-500">AI assessments are advisory. Staff make the final ownership decision.</p>
      <div className="mt-6 space-y-4">
        {rows.length === 0 ? <EmptyState title="Queue is empty" text="Matches awaiting review will appear here." /> : rows.map((m) => (
          <Card key={m.id} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{m.lost.title ?? 'Lost item'} ↔ {m.found.title ?? 'Found item'}</h2>
              <div className="flex gap-2"><Badge tone="navy">{Math.round(m.score)}%</Badge><Badge tone={m.status === 'approved' ? 'green' : 'amber'}>{m.status.replace('_', ' ')}</Badge></div>
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              {m.verification_questions.map((q) => (
                <li key={q.id}>
                  <p className="font-medium">{q.question}</p>
                  {q.verification_answers.map((a, i) => (
                    <p key={i} className="text-slate-600">“{a.answer}” <Badge tone={a.ai_assessment === 'consistent' ? 'green' : a.ai_assessment === 'inconsistent' ? 'red' : 'amber'}>AI: {a.ai_assessment ?? 'n/a'}</Badge></p>
                  ))}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              {m.status === 'verification_pending' && <>
                <Button loading={busy === m.id + 'approved'} onClick={() => decide(m.id, 'approved')}>Approve ownership</Button>
                <Button variant="outline" loading={busy === m.id + 'rejected'} onClick={() => decide(m.id, 'rejected')}>Reject</Button>
              </>}
              {m.status === 'approved' && <Button variant="navy" loading={busy === m.id + 'handed_over'} onClick={() => decide(m.id, 'handed_over')}>Mark handed over</Button>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
