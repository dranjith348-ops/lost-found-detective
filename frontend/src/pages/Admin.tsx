import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Badge, Button, Card, ErrorMessage, Input, Select, Spinner } from '../components/ui';
import { useToast } from '../components/Toast';

interface User { id: string; full_name: string; role: 'student' | 'staff' | 'admin'; is_demo: boolean }
interface Setting { key: string; value: unknown }

export default function Admin() {
  const toast = useToast();
  const [users, setUsers] = useState<User[] | null>(null);
  const [threshold, setThreshold] = useState('40');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    Promise.all([api<User[]>('/admin/users'), api<Setting[]>('/admin/settings')])
      .then(([u, s]) => { setUsers(u); setThreshold(String(s.find((x) => x.key === 'match_threshold')?.value ?? 40)); })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const saveThreshold = async () => {
    setBusy(true);
    try { await api('/admin/settings/match_threshold', { method: 'PUT', body: JSON.stringify({ value: Number(threshold) }) }); toast('success', 'Threshold saved.'); }
    catch (e) { toast('error', e instanceof Error ? e.message : 'Failed'); }
    finally { setBusy(false); }
  };
  const rematch = async () => {
    setBusy(true);
    try { const r = await api<{ newMatches: number }>('/admin/rematch', { method: 'POST' }); toast('success', `${r.newMatches} new matches found.`); }
    catch (e) { toast('error', e instanceof Error ? e.message : 'Failed'); }
    finally { setBusy(false); }
  };
  const setRole = async (id: string, role: string) => {
    try { await api(`/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }); toast('success', 'Role updated.'); load(); }
    catch (e) { toast('error', e instanceof Error ? e.message : 'Failed'); }
  };

  if (error) return <div className="mx-auto max-w-3xl p-8"><ErrorMessage message={error} /></div>;
  if (!users) return <Spinner />;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <h1 className="text-3xl font-bold">Administration</h1>
      <Card className="p-5">
        <h2 className="font-semibold">Match settings</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="th" className="text-sm font-medium">Match threshold (0–100)</label>
            <Input id="th" type="number" min={0} max={100} value={threshold} onChange={(e) => setThreshold(e.target.value)} className="mt-1 w-32" />
          </div>
          <Button loading={busy} onClick={saveThreshold}>Save</Button>
          <Button variant="outline" loading={busy} onClick={rematch}>Re-run matching</Button>
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">Users</h2>
        <ul className="mt-3 divide-y">
          {users.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 py-2">
              <span>{u.full_name} {u.is_demo && <Badge>demo</Badge>}</span>
              <Select aria-label={`Role for ${u.full_name}`} value={u.role} onChange={(e) => setRole(u.id, e.target.value)} className="w-40">
                <option value="student">Student</option><option value="staff">Staff</option><option value="admin">Administrator</option>
              </Select>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
