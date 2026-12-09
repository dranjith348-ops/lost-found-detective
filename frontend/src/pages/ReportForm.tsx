import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus } from 'lucide-react';
import { api } from '../lib/api';
import { CATEGORIES, LOCATIONS, categoryLabel } from '../lib/utils';
import { Button, Card, ErrorMessage, Field, Input, Select, Textarea } from '../components/ui';
import { useToast } from '../components/Toast';

const MAX_BYTES = 5 * 1024 * 1024;
export type FormErrors = Partial<Record<'title' | 'description' | 'when' | 'image', string>>;

export function validate(v: { title: string; description: string; when: string }, file: File | null): FormErrors {
  const e: FormErrors = {};
  if (v.title.trim().length < 3) e.title = 'Enter at least 3 characters.';
  if (v.description.trim().length < 10) e.description = 'Describe the item in at least 10 characters.';
  if (!v.when) e.when = 'Choose when this happened.';
  else if (new Date(v.when) > new Date()) e.when = 'The date cannot be in the future.';
  if (file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) e.image = 'Use a JPEG, PNG or WebP image.';
    else if (file.size > MAX_BYTES) e.image = 'Image must be 5 MB or smaller.';
  }
  return e;
}

export default function ReportForm() {
  const { kind } = useParams<{ kind: 'lost' | 'found' }>();
  const type = kind === 'found' ? 'found' : 'lost';
  const nav = useNavigate();
  const toast = useToast();

  const [v, setV] = useState({ title: '', category: 'wallet', description: '', color: '', brand: '', distinguishing: '', location: LOCATIONS[0], when: '', priv: '' });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const set = (k: keyof typeof v) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError('');
    const errs = validate(v, file);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body = new FormData();
    body.set('type', type); body.set('title', v.title.trim()); body.set('category', v.category);
    body.set('description', v.description.trim()); body.set('campus_location', v.location);
    body.set('occurred_at', new Date(v.when).toISOString());
    for (const [k, val] of [['color', v.color], ['brand', v.brand], ['distinguishing', v.distinguishing], ['private_details', v.priv]] as const)
      if (val.trim()) body.set(k, val.trim());
    if (file) body.set('image', file);

    setBusy(true);
    try {
      const res = await api<{ matchesFound: number }>('/reports', { method: 'POST', body });
      toast('success', res.matchesFound
        ? `Report saved. The AI found ${res.matchesFound} possible match${res.matchesFound > 1 ? 'es' : ''}!`
        : 'Report saved. We will keep watching for matches.');
      nav('/dashboard');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not save report');
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{type === 'lost' ? 'Report a lost item' : 'Report a found item'}</h1>
      <p className="mt-1 text-slate-500">The more detail you add, the better the AI can match.</p>
      <Card className="mt-6 p-6">
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Field label="Item name" htmlFor="title" error={errors.title}>
            <Input id="title" value={v.title} onChange={set('title')} maxLength={120} placeholder="e.g. Black leather wallet" aria-invalid={!!errors.title} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Category" htmlFor="category">
              <Select id="category" value={v.category} onChange={set('category')}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
              </Select>
            </Field>
            <Field label="Campus location" htmlFor="location">
              <Select id="location" value={v.location} onChange={set('location')}>
                {LOCATIONS.map((l) => <option key={l}>{l}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Description" htmlFor="description" error={errors.description}>
            <Textarea id="description" value={v.description} onChange={set('description')} maxLength={2000} aria-invalid={!!errors.description} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Color" htmlFor="color"><Input id="color" value={v.color} onChange={set('color')} placeholder="Black" /></Field>
            <Field label="Brand" htmlFor="brand"><Input id="brand" value={v.brand} onChange={set('brand')} placeholder="Optional" /></Field>
          </div>
          <Field label="Distinguishing characteristics" htmlFor="distinguishing" hint="Stickers, scratches, engravings, contents…">
            <Input id="distinguishing" value={v.distinguishing} onChange={set('distinguishing')} />
          </Field>
          <Field label={`Date & approximate time ${type === 'lost' ? 'lost' : 'found'}`} htmlFor="when" error={errors.when}>
            <Input id="when" type="datetime-local" value={v.when} onChange={set('when')} aria-invalid={!!errors.when} />
          </Field>

          <Field label="Photo" htmlFor="image" hint="JPEG, PNG or WebP, up to 5 MB" error={errors.image}>
            <div className="flex items-center gap-4">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50">
                {preview ? <img src={preview} alt="Selected item preview" className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6 text-slate-400" aria-hidden />}
              </div>
              <div className="space-y-2">
                <Input id="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                {file && <Button type="button" variant="ghost" className="py-1" onClick={() => setFile(null)}>Remove photo</Button>}
              </div>
            </div>
          </Field>

          <Field label="Private ownership details (optional)" htmlFor="priv"
            hint={type === 'lost'
              ? 'Never shown publicly. Visible only to you and verifying staff.'
              : 'Never shown publicly. Used to check the real owner’s answers, e.g. what is inside.'}>
            <Textarea id="priv" value={v.priv} onChange={set('priv')} maxLength={1000} />
          </Field>

          {serverError && <ErrorMessage message={serverError} />}
          <Button type="submit" loading={busy} className="w-full">{busy ? 'Saving and matching…' : 'Submit report'}</Button>
        </form>
      </Card>
    </div>
  );
}
