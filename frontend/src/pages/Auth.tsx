import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Badge, Button, Card, ErrorMessage, Field, Input } from '../components/ui';

// Fictional demo accounts. Created by backend/scripts/seed.ts — never real people.
const DEMO = [
  { role: 'Student', email: 'demo.student@example.edu', name: 'Demo Student (fictional)' },
  { role: 'Campus staff', email: 'demo.staff@example.edu', name: 'Demo Staff (fictional)' },
  { role: 'Administrator', email: 'demo.admin@example.edu', name: 'Demo Admin (fictional)' },
];
const DEMO_PASSWORD = 'DemoPass#2026';

export default function Auth() {
  const nav = useNavigate();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    const { data, error } = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
    setBusy(false);
    if (error) return setError(error.message);
    if (mode === 'signup' && !data.session) return setNotice('Check your email to confirm your account, then sign in.');
    nav('/dashboard');
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-6 px-4 py-12 md:grid-cols-2">
      <Card className="p-6">
        <h1 className="text-2xl font-bold">{mode === 'signin' ? 'Sign in' : 'Create account'}</h1>
        <p className="mt-1 text-sm text-slate-500">New accounts are students. Staff and admin roles are granted by an administrator.</p>
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate={false}>
          {mode === 'signup' && (
            <Field label="Full name" htmlFor="name"><Input id="name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          )}
          <Field label="Email" htmlFor="email"><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password" htmlFor="password" hint={mode === 'signup' ? 'At least 8 characters' : undefined}>
            <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
          </Field>
          {error && <ErrorMessage message={error} />}
          {notice && <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}
          <Button type="submit" loading={busy} className="w-full">{mode === 'signin' ? 'Sign in' : 'Sign up'}</Button>
        </form>
        <button className="mt-4 text-sm text-brand-700 underline" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'Need an account? Sign up' : 'Already registered? Sign in'}
        </button>
      </Card>

      <Card className="border-brand-100 bg-brand-50 p-6">
        <Badge>Demo mode</Badge>
        <h2 className="mt-3 text-lg font-semibold">Try it with fictional accounts</h2>
        <p className="mt-1 text-sm text-slate-600">These accounts and all sample reports are fictional. No real student data is used.</p>
        <ul className="mt-4 space-y-2">
          {DEMO.map((d) => (
            <li key={d.email}>
              <Button variant="outline" className="w-full justify-between" onClick={() => { setMode('signin'); setEmail(d.email); setPassword(DEMO_PASSWORD); }}>
                <span>{d.role}</span><span className="text-xs font-normal text-slate-500">{d.email}</span>
              </Button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Click an account to fill the form, then press Sign in.</p>
      </Card>
    </div>
  );
}
