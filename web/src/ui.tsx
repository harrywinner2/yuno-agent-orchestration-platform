import type { ReactNode } from 'react';
import { IconAlert, IconInbox } from './icons';

/** role -> css class used by avatars / badges / nodes */
export function roleClass(role: string | undefined): string {
  const r = (role ?? '').toLowerCase();
  if (r.includes('cod')) return 'coder';
  if (r.includes('review')) return 'reviewer';
  if (r.includes('deploy')) return 'deployer';
  if (r.includes('research')) return 'researcher';
  if (r.includes('writ')) return 'writer';
  if (r.includes('edit')) return 'editor';
  return '';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2);
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function Avatar({ name, role, lg }: { name: string; role?: string; lg?: boolean }) {
  return (
    <div className={`avatar ${roleClass(role)} ${lg ? 'lg' : ''}`}>{initials(name)}</div>
  );
}

export function StatusDot({ status }: { status: string }) {
  return <span className={`dot ${status}`} />;
}

export function Badge({
  status,
  children,
  dot,
}: {
  status?: string;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span className={`badge ${status ?? ''}`}>
      {dot && <span className={`dot ${status ?? ''}`} />}
      {children}
    </span>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="stack" style={{ padding: 'var(--sp-4)' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 54 }} />
      ))}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty">
      <IconInbox size={38} />
      <h3>{title}</h3>
      {hint && <div className="faint">{hint}</div>}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="banner err">
      <IconAlert size={16} />
      <div>{message}</div>
    </div>
  );
}

export function Banner({
  kind = 'info',
  children,
}: {
  kind?: 'info' | 'warn' | 'err' | 'ok';
  children: ReactNode;
}) {
  return (
    <div className={`banner ${kind}`}>
      <IconAlert size={16} />
      <div>{children}</div>
    </div>
  );
}

// ---- formatters -----------------------------------------------------------

export function fmtCost(n: number | null | undefined): string {
  if (n == null) return '$0.00';
  return `$${n.toFixed(n < 1 ? 4 : 2).replace(/0+$/, (m) => (m.length > 2 ? m.slice(0, 2) : m))}`;
}

export function money(n: number | null | undefined): string {
  if (n == null) return '$0.00';
  return `$${n.toFixed(n < 0.01 && n > 0 ? 4 : 2)}`;
}

export function fmtTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function clock(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '--:--:--';
  return d.toTimeString().slice(0, 8);
}
