import { api } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { Badge, ErrorState, Loading } from '../ui';

export default function Settings() {
  const live = useLive();
  const settings = useAsync(() => api.getSettings(), []);

  if (settings.loading) return <div className="content"><div className="wrap"><Loading rows={4} /></div></div>;
  if (settings.error || !settings.data)
    return <div className="content"><div className="wrap"><ErrorState message={settings.error ?? 'Failed to load settings'} /></div></div>;

  const s = settings.data;

  return (
    <div className="content">
      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>Settings</h1>
            <p>Runtime, provider &amp; cost configuration · single-operator local tool</p>
          </div>
        </div>

        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="stack">
            <div className="card card-pad">
              <div className="section-label">Execution runtime</div>
              <div className="list-row">
                <span className={`dot ${s.runtime.active === 'opencode' && s.runtime.opencodeAvailable ? 'connected' : 'idle'}`} />
                <div className="meta">
                  <b>OpenCode</b>
                  <span className="mono"> · opencode serve adapter</span>
                </div>
                <Badge status={s.runtime.opencodeAvailable ? 'ok' : 'idle'}>
                  {s.runtime.active === 'opencode' ? 'active' : s.runtime.opencodeAvailable ? 'available' : 'down'}
                </Badge>
              </div>
              <div className="list-row">
                <span className={`dot ${s.runtime.active === 'directllm' ? 'connected' : 'idle'}`} />
                <div className="meta">
                  <b>DirectLLM (OpenAI)</b>
                  <span> · fallback if binary absent</span>
                </div>
                <Badge status={s.runtime.active === 'directllm' ? 'ok' : 'idle'}>
                  {s.runtime.active === 'directllm' ? 'active' : s.runtime.directllmAvailable ? 'standby' : 'down'}
                </Badge>
              </div>
              <div className="hint">
                If the OpenCode binary is missing at boot, the platform auto-selects DirectLLM so the demo never hard-fails.
              </div>
              <div className="divider" />
              <div className="field">
                <label>Default model</label>
                <input className="input mono" readOnly value={s.models.default} />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Reviewer model (verdict quality)</label>
                <input className="input mono" readOnly value={s.models.reviewer} />
              </div>
            </div>

            <div className="card card-pad">
              <div className="section-label">Real-time transport</div>
              <div className="list-row" style={{ marginBottom: 0 }}>
                <span className={`dot ${live.connected ? 'running' : 'error'}`} />
                <div className="meta">
                  <b>WebSocket</b>
                  <span className="mono"> · /ws · {live.connected ? 'connected' : 'offline'}</span>
                </div>
                <Badge status={live.connected ? 'ok' : 'error'}>{live.connected ? 'live' : 'down'}</Badge>
              </div>
              <div className="hint">FE↔BE live updates: status, logs, messages, run progress, cost.</div>
            </div>
          </div>

          <div className="stack">
            <div className="card card-pad">
              <div className="section-label">Provider keys — status only (values never shown)</div>
              <div className="list-row">
                <span className={`dot ${s.keys.openai ? 'ok' : 'idle'}`} />
                <div className="meta">
                  <b>OPENAI_API_KEY</b>
                  <span className="mono"> · powers runtime turns</span>
                </div>
                <Badge status={s.keys.openai ? 'ok' : 'idle'}>{s.keys.openai ? 'set' : 'unset'}</Badge>
              </div>
              <div className="list-row">
                <span className={`dot ${s.keys.telegram ? 'ok' : 'idle'}`} />
                <div className="meta">
                  <b>TELEGRAM_BOT_TOKEN</b>
                  <span className="mono"> · enables the Telegram channel</span>
                </div>
                <Badge status={s.keys.telegram ? 'ok' : 'idle'}>{s.keys.telegram ? 'set' : 'unset'}</Badge>
              </div>
              <div className="hint">
                Keys live in an untracked <span className="mono">.env</span> / Railway secret. The browser never receives them.
              </div>
            </div>

            <div className="card card-pad">
              <div className="section-label">Cost rates (estimate = tokens × rate)</div>
              <div className="field-row">
                <div className="field">
                  <label>Input $ / 1M tok</label>
                  <input className="input mono" readOnly value={s.cost.per1mInput} />
                </div>
                <div className="field">
                  <label>Output $ / 1M tok</label>
                  <input className="input mono" readOnly value={s.cost.per1mOutput} />
                </div>
              </div>
              <div className="divider" />
              <div className="gap-s muted" style={{ fontSize: 'var(--fs-sm)' }}>
                <span className="badge tool">SQLite</span> agents · memory · workflow state · runs · messages all persisted to{' '}
                <span className="mono">yuno.sqlite</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
