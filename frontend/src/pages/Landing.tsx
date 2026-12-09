import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ScanSearch, ShieldCheck, Handshake, PackageSearch, PackageCheck, Sparkles, Trophy } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Spinner } from '../components/ui';
import { ItemCard } from '../components/ItemCard';

interface Stats { lost_reports: number; found_reports: number; recovered: number; matches_suggested: number }
interface Recent { id: string; type: 'lost' | 'found'; title: string; category: string; campus_location: string; occurred_at: string; image_url: string | null }
interface Story { id: string; title: string; category: string; campus_location: string }

const STEPS = [
  { icon: PackageSearch, title: 'Report', text: 'Post what you lost or found with a photo, details and where it happened.' },
  { icon: ScanSearch, title: 'AI matches', text: 'Gemini reads photos and descriptions, then scores every candidate transparently.' },
  { icon: ShieldCheck, title: 'Verify', text: 'Answer ownership questions only the real owner could answer.' },
  { icon: Handshake, title: 'Recover', text: 'Campus staff approve and coordinate a safe handover.' },
];

export default function Landing() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<Recent[] | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api<Stats>('/public/stats'), api<Recent[]>('/public/recent'), api<Story[]>('/public/stories')])
      .then(([s, r, st]) => { setStats(s); setRecent(r); setStories(st); })
      .catch(() => { setError('Live data is unavailable right now.'); setRecent([]); });
  }, []);

  const tiles = [
    { label: 'Lost reports', value: stats?.lost_reports, icon: PackageSearch },
    { label: 'Found reports', value: stats?.found_reports, icon: PackageCheck },
    { label: 'Items recovered', value: stats?.recovered, icon: Trophy },
    { label: 'AI matches suggested', value: stats?.matches_suggested, icon: Sparkles },
  ];

  return (
    <>
      <section className="bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700 text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center md:py-24">
          <h1 className="text-4xl font-extrabold tracking-tight md:text-6xl">Lost &amp; Found Detective</h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-navy-100">Lost something? Let AI help you find it.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/report/lost"><Button className="w-56">Report Lost Item</Button></Link>
            <Link to="/report/found"><Button variant="outline" className="w-56">Report Found Item</Button></Link>
            <Link to="/search"><Button variant="ghost" className="w-56 text-white hover:bg-white/10">Search Items</Button></Link>
          </div>
        </div>
      </section>

      <section aria-label="Live statistics" className="mx-auto -mt-8 grid max-w-6xl grid-cols-2 gap-4 px-4 md:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5">
            <Icon className="h-5 w-5 text-brand-600" aria-hidden />
            <p className="mt-2 text-3xl font-bold" data-testid="stat-value">{value ?? '—'}</p>
            <p className="text-sm text-slate-500">{label}</p>
          </Card>
        ))}
      </section>
      {error && <p className="mt-4 text-center text-sm text-slate-500">{error}</p>}

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-2xl font-bold">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title}>
              <Card className="h-full p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-brand-700"><Icon className="h-5 w-5" aria-hidden /></span>
                <h3 className="mt-3 font-semibold">{i + 1}. {title}</h3>
                <p className="mt-1 text-sm text-slate-500">{text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-2xl font-bold">Recently reported</h2>
        {recent === null ? <Spinner /> : recent.length === 0
          ? <p className="mt-4 text-slate-500">No reports yet. Be the first to report an item.</p>
          : <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{recent.map((r) => <ItemCard key={r.id} item={r} />)}</div>}
      </section>

      <section className="bg-navy-50 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="flex items-center gap-2 text-2xl font-bold"><Bell className="h-6 w-6 text-brand-600" aria-hidden />Recovery success stories</h2>
          {stories.length === 0
            ? <p className="mt-4 text-slate-500">Recovered items will be celebrated here.</p>
            : <div className="mt-6 grid gap-4 md:grid-cols-3">{stories.map((s) => (
                <Card key={s.id} className="p-5">
                  <p className="font-semibold">{s.title}</p>
                  <p className="mt-1 text-sm text-slate-500">Reunited with its owner after being found at {s.campus_location}.</p>
                </Card>))}</div>}
        </div>
      </section>
    </>
  );
}
