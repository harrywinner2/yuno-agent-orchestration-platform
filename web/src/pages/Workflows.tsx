import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { Badge, Empty, ErrorState, Loading, timeAgo } from '../ui';
import { IconCode, IconPlus, IconSearch } from '../icons';

export default function Workflows() {
  const nav = useNavigate();
  const workflows = useAsync(() => api.listWorkflows(), []);
  const templates = useAsync(() => api.listTemplates(), []);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function loadTemplate(key: string) {
    setLoadingKey(key);
    setErr(null);
    try {
      const wf = await api.loadTemplate(key);
      nav(`/workflows/${wf.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingKey(null);
    }
  }

  async function newWorkflow() {
    setCreating(true);
    setErr(null);
    try {
      const wf = await api.createWorkflow({
        name: 'Untitled workflow',
        description: '',
        graph: {
          nodes: [
            { id: 'start', agent_id: null, label: 'Start', kind: 'start', position: { x: 60, y: 180 } },
            { id: 'end', agent_id: null, label: 'Done', kind: 'end', position: { x: 520, y: 180 } },
          ],
          edges: [],
        },
      });
      nav(`/workflows/${wf.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="content">
      <div className="wrap-full">
        <div className="page-head">
          <div>
            <h1>Workflows</h1>
            <p>Wire agents into graphs with conditional + feedback edges</p>
          </div>
          <div className="spacer" />
          <button className="btn primary" onClick={() => void newWorkflow()} disabled={creating}>
            <IconPlus size={15} /> {creating ? 'Creating…' : 'New workflow'}
          </button>
        </div>

        {err && <ErrorState message={err} />}

        <div className="section-label">Load template</div>
        {templates.loading ? (
          <Loading rows={1} />
        ) : (
          <div className="grid grid-2" style={{ marginBottom: 'var(--sp-6)' }}>
            {(templates.data ?? []).map((t) => {
              const accent = t.key.includes('dev') ? 'var(--role-coder)' : 'var(--role-research)';
              const Icon = t.key.includes('dev') ? IconCode : IconSearch;
              return (
                <div className="card card-pad" key={t.key} style={{ borderLeft: `3px solid ${accent}` }}>
                  <div className="gap-m" style={{ alignItems: 'flex-start' }}>
                    <div className="avatar lg" style={{ color: accent, background: 'var(--surface-2)' }}>
                      <Icon size={20} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ fontSize: 'var(--fs-md)', fontWeight: 600, margin: 0 }}>{t.name}</h3>
                      <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
                        {t.description}
                      </p>
                    </div>
                  </div>
                  <div className="gap-s" style={{ marginTop: 'var(--sp-4)' }}>
                    {t.agents.map((a) => (
                      <span className="badge tool" key={a}>
                        {a}
                      </span>
                    ))}
                  </div>
                  <button className="btn primary sm" style={{ marginTop: 'var(--sp-4)' }} onClick={() => void loadTemplate(t.key)} disabled={loadingKey === t.key}>
                    {loadingKey === t.key ? 'Loading…' : 'Load & edit →'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="section-label">Your workflows</div>
        {workflows.loading ? (
          <Loading rows={3} />
        ) : (workflows.data ?? []).length === 0 ? (
          <div className="card">
            <Empty title="No workflows yet" hint="Load a template above, or create a blank workflow." />
          </div>
        ) : (
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Workflow</th>
                  <th>Nodes / Edges</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(workflows.data ?? []).map((w) => (
                  <tr className="clickable" key={w.id} onClick={() => nav(`/workflows/${w.id}`)}>
                    <td>
                      <b>{w.name}</b>
                      <div className="mono faint" style={{ fontSize: 'var(--fs-xs)' }}>
                        {w.id}
                      </div>
                    </td>
                    <td className="mono">
                      {w.graph.nodes.length} / {w.graph.edges.length}
                    </td>
                    <td>
                      <Badge status={w.status} dot>
                        {w.status || 'draft'}
                      </Badge>
                    </td>
                    <td className="faint">{timeAgo(w.updated_at)}</td>
                    <td className="right">
                      <button
                        className="btn ghost sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          nav(`/workflows/${w.id}`);
                        }}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
