import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLive } from './live';
import { useAsync } from './useAsync';
import { api } from './api';
import { money } from './ui';
import {
  IconAgents,
  IconChannels,
  IconDashboard,
  IconMessages,
  IconSettings,
  IconWorkflows,
} from './icons';

function Crumbs() {
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  let label = 'Dashboard';
  if (parts[0] === 'agents') label = parts[1] ? `Agents › ${parts[1] === 'new' ? 'New agent' : parts[1]}` : 'Agents';
  else if (parts[0] === 'workflows') label = parts[1] ? `Workflows › ${parts[1] === 'new' ? 'New' : parts[1]}` : 'Workflows';
  else if (parts[0] === 'runs') label = `Run › ${parts[1] ?? ''}`;
  else if (parts[0] === 'channels') label = 'Channels';
  else if (parts[0] === 'messages') label = 'Message trail';
  else if (parts[0] === 'settings') label = 'Settings';
  const [head, ...rest] = label.split(' › ');
  return (
    <div className="crumbs">
      <b>{head}</b>
      {rest.map((r, i) => (
        <span key={i}>
          <span style={{ color: 'var(--text-faint)' }}> › </span>
          <span className="faint">{r}</span>
        </span>
      ))}
    </div>
  );
}

export default function Layout() {
  const live = useLive();
  const stats = useAsync(() => api.getStats(), []);
  const settings = useAsync(() => api.getSettings(), []);

  const costToday = live.costTotal ?? stats.data?.costToday ?? 0;
  const agentsCount = stats.data?.agents;
  const wfCount = useAsync(() => api.listWorkflows().then((w) => w.length), []);
  const chCount = useAsync(() => api.listChannels().then((c) => c.length), []);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: IconDashboard, end: true },
    { to: '/agents', label: 'Agents', icon: IconAgents, count: agentsCount },
    { to: '/workflows', label: 'Workflows', icon: IconWorkflows, count: wfCount.data ?? undefined },
  ];
  const inspectItems = [
    { to: '/channels', label: 'Channels', icon: IconChannels, count: chCount.data ?? undefined },
    { to: '/messages', label: 'Message trail', icon: IconMessages },
    { to: '/settings', label: 'Settings', icon: IconSettings },
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">
            <svg viewBox="0 0 24 24" fill="none" width="16" height="16">
              <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
              <circle cx="12" cy="12" r="2.4" fill="#fff" />
            </svg>
          </div>
          <div className="name">
            Yuno<small>Orchestrator</small>
          </div>
        </div>
        <nav className="nav">
          <div className="nav-label">Operate</div>
          {navItems.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              <it.icon size={17} /> {it.label}
              {it.count != null && <span className="count">{it.count}</span>}
            </NavLink>
          ))}
          <div className="nav-label">Inspect</div>
          {inspectItems.map((it) => (
            <NavLink key={it.to} to={it.to} className={({ isActive }) => (isActive ? 'active' : '')}>
              <it.icon size={17} /> {it.label}
              {it.count != null && <span className="count">{it.count}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="row">
            <span className={`dot ${settings.data?.runtime.configured ? 'connected' : 'idle'}`} /> Runtime{' '}
            <span className="mono" style={{ color: 'var(--text-dim)' }}>
              {settings.data?.runtime.active ?? '—'}
            </span>
          </div>
          <div className="row">
            <span className={`dot ${live.connected ? 'running' : 'error'}`} /> WS{' '}
            <span className="mono" style={{ color: 'var(--text-dim)' }}>
              {live.connected ? 'connected' : 'offline'}
            </span>
          </div>
          <div className="row faint">v0.3.1 · {settings.data?.models.default ?? 'gpt-4o-mini'}</div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Crumbs />
          <div className="spacer" />
          <span className="pill cost">
            Cost today <b>&nbsp;{money(costToday)}</b>
          </span>
          <span className={`pill ${live.connected ? 'live' : 'off'}`}>
            <span className={`dot ${live.connected ? 'running' : 'error'}`} />
            {live.connected ? 'Live' : 'Offline'}
          </span>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
