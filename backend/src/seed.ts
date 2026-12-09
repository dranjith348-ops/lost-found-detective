// Seeds FICTIONAL demo accounts and sample reports. Run: npm run seed (after build) or tsx src/seed.ts
import { db } from './services/supabase';
import { runMatching } from './services/matcher';

const PASSWORD = 'DemoPass#2026';
const ACCOUNTS = [
  { email: 'demo.student@example.edu', name: 'Demo Student (fictional)', role: 'student' },
  { email: 'demo.finder@example.edu', name: 'Demo Finder (fictional)', role: 'student' },
  { email: 'demo.staff@example.edu', name: 'Demo Staff (fictional)', role: 'staff' },
  { email: 'demo.admin@example.edu', name: 'Demo Admin (fictional)', role: 'admin' },
] as const;

const daysAgo = (d: number, h = 0) => new Date(Date.now() - d * 864e5 - h * 36e5).toISOString();

const SAMPLES = [
  { who: 'demo.student@example.edu', type: 'lost', title: 'Black leather wallet', category: 'wallet', color: 'black', brand: 'Fossil',
    description: 'Black leather bifold wallet with a silver clasp, small tear on one corner.', distinguishing: 'silver clasp torn corner',
    campus_location: 'Main Library', occurred_at: daysAgo(2, 4), priv: 'Contains a blue library card and a folded metro pass.' },
  { who: 'demo.finder@example.edu', type: 'found', title: 'Black wallet near library desk', category: 'wallet', color: 'black', brand: 'Fossil',
    description: 'Found a black leather wallet with a silver clasp at the library help desk.', distinguishing: 'silver clasp corner damage',
    campus_location: 'Main Library', occurred_at: daysAgo(2), priv: 'Has a blue library card inside.' },
  { who: 'demo.student@example.edu', type: 'lost', title: 'Silver wireless earbuds case', category: 'earbuds', color: 'white', brand: 'Sony',
    description: 'White charging case for wireless earbuds with a green sticker on the lid.', distinguishing: 'green sticker lid',
    campus_location: 'Cafeteria', occurred_at: daysAgo(1, 6), priv: 'Left earbud has a scratch.' },
  { who: 'demo.finder@example.edu', type: 'found', title: 'Blue backpack', category: 'bag', color: 'blue', brand: 'Wildcraft',
    description: 'Blue backpack with a keychain shaped like a fox.', distinguishing: 'fox keychain',
    campus_location: 'Sports Complex', occurred_at: daysAgo(1), priv: 'Contains a physics notebook.' },
  { who: 'demo.finder@example.edu', type: 'found', title: 'Casio digital watch', category: 'watch', color: 'black', brand: 'Casio',
    description: 'Black Casio digital watch with a cracked strap.', distinguishing: 'cracked strap',
    campus_location: 'Engineering Block', occurred_at: daysAgo(3), priv: 'Back plate engraved with initials.' },
];

async function main() {
  const ids: Record<string, string> = {};
  for (const a of ACCOUNTS) {
    const { data, error } = await db().auth.admin.createUser({
      email: a.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: a.name },
    });
    let id = data.user?.id;
    if (error && !id) {
      const { data: list } = await db().auth.admin.listUsers({ perPage: 200 });
      id = list.users.find((u) => u.email === a.email)?.id;
    }
    if (!id) throw new Error(`Could not create ${a.email}: ${error?.message}`);
    ids[a.email] = id;
    await db().from('profiles').upsert({ id, full_name: a.name, role: a.role, is_demo: true });
  }

  for (const s of SAMPLES) {
    const { who, priv, ...fields } = s;
    const { data: r } = await db().from('reports')
      .insert({ ...fields, owner_id: ids[who], is_demo: true }).select('id').single();
    if (r) await db().from('report_private_details').insert({ report_id: r.id, details: priv });
  }
  const { data: all } = await db().from('reports').select('id').eq('is_demo', true);
  for (const r of all ?? []) await runMatching(r.id);
  console.log('Demo data ready. Password for all demo accounts:', PASSWORD);
}

main().catch((e) => { console.error(e); process.exit(1); });
