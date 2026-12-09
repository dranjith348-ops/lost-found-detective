import { useEffect, useState } from 'react';
import { api, type Report } from '../lib/api';
import { CATEGORIES, categoryLabel } from '../lib/utils';
import { EmptyState, ErrorMessage, Input, Select, Spinner } from '../components/ui';
import { ItemCard } from '../components/ItemCard';
import { useAuth } from '../components/AuthContext';
import { Link } from 'react-router-dom';

export default function Search() {
  const { me } = useAuth();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [items, setItems] = useState<Report[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!me) return;
    setItems(null); setError('');
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (q) p.set('q', q); if (type) p.set('type', type); if (category) p.set('category', category);
      api<Report[]>(`/reports?${p}`).then(setItems).catch((e: Error) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q, type, category, me]);

  if (!me) return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <EmptyState title="Sign in to search" text="Searching reports requires an account so private data stays protected."
        action={<Link className="text-brand-700 underline" to="/auth">Go to sign in</Link>} />
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">Search items</h1>
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <Input aria-label="Search by name" placeholder="Search by name…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label="Report type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Lost &amp; found</option><option value="lost">Lost</option><option value="found">Found</option>
        </Select>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
        </Select>
      </div>
      <div className="mt-8">
        {error ? <ErrorMessage message={error} />
          : items === null ? <Spinner label="Searching…" />
          : items.length === 0 ? <EmptyState title="No items found" text="Try different filters or report the item yourself." />
          : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>}
      </div>
    </div>
  );
}
