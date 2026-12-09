import { useState } from 'react';
import { Link, NavLink, Outlet, Navigate } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { Button } from './ui';
import { cn } from '../lib/utils';

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-bold text-white">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600" aria-hidden><Search className="h-4 w-4" /></span>
      Lost &amp; Found Detective
    </Link>
  );
}

export function Layout() {
  const { me, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const links = [
    { to: '/search', label: 'Search' },
    ...(me ? [
      { to: '/report/lost', label: 'Report Lost' },
      { to: '/report/found', label: 'Report Found' },
      { to: '/dashboard', label: 'Dashboard' },
    ] : []),
    ...(me && me.role !== 'student' ? [{ to: '/staff', label: 'Staff' }] : []),
    ...(me?.role === 'admin' ? [{ to: '/admin', label: 'Admin' }] : []),
  ];
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn('rounded-md px-3 py-2 text-sm font-medium text-navy-100 hover:bg-navy-700', isActive && 'bg-navy-700 text-white');

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {links.map((l) => <NavLink key={l.to} to={l.to} className={linkClass}>{l.label}</NavLink>)}
            {me
              ? <Button variant="outline" className="ml-2 py-1.5" onClick={signOut}>Sign out</Button>
              : <Link to="/auth"><Button className="ml-2 py-1.5">Sign in</Button></Link>}
          </nav>
          <button className="text-white md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}
            onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <nav aria-label="Mobile" className="flex flex-col gap-1 px-4 pb-3 md:hidden" onClick={() => setOpen(false)}>
            {links.map((l) => <NavLink key={l.to} to={l.to} className={linkClass}>{l.label}</NavLink>)}
            {me ? <Button variant="outline" onClick={signOut}>Sign out</Button>
                : <Link to="/auth"><Button className="w-full">Sign in</Button></Link>}
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="bg-navy-900 py-6 text-center text-sm text-navy-100">
        Lost &amp; Found Detective · Campus project · Demo data is entirely fictional
      </footer>
    </div>
  );
}

export function Protected({ roles, children }: { roles?: string[]; children: React.ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return <div role="status" className="p-12 text-center text-slate-500">Loading…</div>;
  if (!me) return <Navigate to="/auth" replace />;
  if (roles && !roles.includes(me.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
