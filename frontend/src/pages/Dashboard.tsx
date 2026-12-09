import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { api, type Match, type Report } from '../lib/api';
import { Badge, Button, Card, EmptyState, ErrorMessage, Spinner, Textarea } from '../components/ui';
import { ItemCard } from '../components/ItemCard';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/Toast';
import { categoryLabel } from '../lib/utils';

interface Notice { id: string; message: string; read: boolean; created_at: string }

const STATUS_TONE: Record<string, 'purple' | 'amber' | 'green' | 'red' | 'navy'> = {
  suggested: 'purple', verification_pending: 'amber', approved: 'green', handed_over: 'green', rejected: 'red',
};

export function MatchCard({ match, canAnswer, onAnswered }: { match: Match; canAnswer: boolean; onAnswered: () => void }) {
  const toast = useToast();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const b = match.breakdown;
  const pct = (k: string) => (typeof b[k] === 'number' ? `${Math.round(b[k] as number)}` : 'n/a');

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/matches/${match.id}/answers`, {
        method: 'POST',
        body: JSON.stringify({ answers: match.verification_questions.map((q) => ({ question_id: q.id, answer: answers[q.id] ?? '' })) }),
      });
      toast('success', 'Answers sent. Staff will review them.');
      onAnswered();
    } catch (e) { toast('error', e instanceof Error ? e.message : 'Could not send answers'); }
    finally { setBusy(false); }
  };
  const complete = match.verification_questions.every((q) => (answers[q.id] ?? '').trim());

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{match.lost.title} <span className="text-slate-400">↔</span> {match.found.title}</h3>
          <p className="text-sm text-slate-500">Lost near {match.lost.campus_location} · Found at {match.found.campus_location}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={STATUS_TONE[match.status] ?? 'navy'}>{match.status.replace('_', ' ')}</Badge>
          <span className="rounded-lg bg-navy-800 px-3 py-1 text-lg font-bold text-white" aria-label={`Match score ${match.score} out of 100`}>{Math.round(match.score)}%</span>
        </div>
      </div>

      <p className="mt-3 flex gap-2 text-sm"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />{match.explanation}</p>

      <dl className="mt-4 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-5">
        {(['image', 'description', 'attributes', 'time', 'location'] as const).map((k) => (
          <div key={k} className="rounded-lg bg-slate-50 p-2"><dt className="capitalize text-slate-500">{k}</dt><dd className="text-base font-semibold">{pct(k)}</dd></div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="flex items-center gap-1 text-sm font-semibold text-green-700"><CheckCircle2 className="h-4 w-4" aria-hidden />Matching</h4>
          <ul className="mt-1 list-disc pl-5 text-sm">{match.matching_attributes.length ? match.matching_attributes.map((a) => <li key={a}>{a}</li>) : <li className="text-slate-400">None</li>}</ul>
        </div>
        <div>
          <h4 className="flex items-center gap-1 text-sm font-semibold text-amber-700"><AlertTriangle className="h-4 w-4" aria-hidden />Conflicting</h4>
          <ul className="mt-1 list-disc pl-5 text-sm">{match.conflicting_details.length ? match.conflicting_details.map((a) => <li key={a}>{a}</li>) : <li className="text-slate-400">None</li>}</ul>
        </div>
      </div>

      {canAnswer && match.status === 'suggested' && (
        <div className="mt-5 space-y-3 border-t pt-4">
          <h4 className="font-semibold">Verify ownership</h4>
          {match.verification_questions.map((q) => (
            <div key={q.id}>
              <label htmlFor={q.id} className="text-sm font-medium">{q.question}</label>
              <Textarea id={q.id} className="mt-1 min-h-16" maxLength={500} value={answers[q.id] ?? ''} onChange={(e) => setAnswers((s) => ({ ...s, [q.id]: e.target.value }))} />
            </div>
          ))}
          <Button loading={busy} disabled={!complete} onClick={submit}>Submit answers</Button>
        </div>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const { me } = useAuth();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    Promise.all([api<Report[]>('/reports?mine=true'), api<Match[]>('/matches'), api<Notice[]>('/notifications')])
      .then(([r, m, n]) => { setReports(r); setMatches(m); setNotices(n); })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <div className="mx-auto max-w-3xl p-8"><ErrorMessage message={error} /></div>;
  if (!reports || !matches) return <Spinner label="Loading your dashboard…" />;

  const unread = notices.filter((n) => !n.read);
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Hi, {me?.fullName}</h1>
          <p className="text-slate-500">Track your reports, AI matches and recoveries.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/report/lost"><Button>Report lost</Button></Link>
          <Link to="/report/found"><Button variant="navy">Report found</Button></Link>
        </div>
      </div>

      <section aria-labelledby="notif">
        <div className="flex items-center justify-between">
          <h2 id="notif" className="text-xl font-semibold">Notifications {unread.length > 0 && <Badge>{unread.length} new</Badge>}</h2>
          {unread.length > 0 && <Button variant="ghost" onClick={() => api('/notifications/read', { method: 'POST' }).then(load)}>Mark all read</Button>}
        </div>
        {notices.length === 0 ? <p className="mt-2 text-sm text-slate-500">Nothing yet.</p> : (
          <ul className="mt-3 space-y-2">{notices.slice(0, 5).map((n) => (
            <li key={n.id}><Card className={`px-4 py-3 text-sm ${n.read ? '' : 'border-brand-500'}`}>{n.message}</Card></li>))}</ul>)}
      </section>

      <section aria-labelledby="matches">
        <h2 id="matches" className="text-xl font-semibold">AI matches</h2>
        <div className="mt-3 space-y-4">
          {matches.length === 0
            ? <EmptyState title="No matches yet" text="We re-check every time a new report arrives. You will be notified immediately." />
            : matches.map((m) => <MatchCard key={m.id} match={m} canAnswer={m.lost.owner_id === me?.id} onAnswered={load} />)}
        </div>
      </section>

      <section aria-labelledby="mine">
        <h2 id="mine" className="text-xl font-semibold">My reports</h2>
        {reports.length === 0
          ? <div className="mt-3"><EmptyState title="No reports yet" text="Report a lost or found item to get started." /></div>
          : <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{reports.map((r) => (
              <div key={r.id}><ItemCard item={r} /><p className="mt-1 text-xs text-slate-500">{categoryLabel(r.category)} · status: {r.status}</p></div>))}</div>}
      </section>
    </div>
  );
}
