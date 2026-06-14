import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ReactFlow, {
  Background,
  Controls,
  Handle,
  Position,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type NodeProps,
  type ReactFlowInstance,
} from 'reactflow';
import { api, ApiError } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { Badge, Banner, ErrorState, Loading, roleClass } from '../ui';
import { IconCheck, IconPlay } from '../icons';
import type { Agent, EdgeWhen, Workflow, WorkflowEdge, WorkflowGraph, WorkflowNode } from '../types';

type NodeData = {
  label: string;
  role?: string;
  kind: WorkflowNode['kind'];
  agent_id: string | null;
  tools?: string[];
  liveStatus?: string;
};

const EDGE_COLOR: Record<EdgeWhen, string> = {
  approved: 'var(--ok)',
  rejected: 'var(--err)',
  always: 'var(--text-faint)',
};

function AgentNode({ data, selected }: NodeProps<NodeData>) {
  if (data.kind !== 'agent') {
    return (
      <>
        {data.kind === 'end' && <Handle type="target" position={Position.Left} />}
        <div className={`rf-node terminal ${selected ? 'sel' : ''}`}>{data.label}</div>
        {data.kind === 'start' && <Handle type="source" position={Position.Right} />}
      </>
    );
  }
  const rc = roleClass(data.role);
  const st = data.liveStatus;
  return (
    <div className={`rf-node ${rc} ${selected ? 'sel' : ''} ${st ? `st-${st}` : ''}`}>
      <Handle type="target" position={Position.Left} />
      <div className="nhead">
        <span className={`dot ${st ?? 'idle'}`} />
        <b>{data.label.split('·')[0].trim()}</b>
        {data.role && <span className={`badge ${rc}`}>{data.role}</span>}
      </div>
      <div className="nrole">{data.agent_id ? data.agent_id.slice(0, 14) : 'unbound'}</div>
      {data.tools && data.tools.length > 0 && (
        <div className="ntools">
          {data.tools.slice(0, 3).map((t) => (
            <span className="badge tool" key={t}>
              {t}
            </span>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { agent: AgentNode };

export default function WorkflowBuilder() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const live = useLive();

  const wf = useAsync(() => api.getWorkflow(id), [id]);
  const agentsQ = useAsync(() => api.listAgents(), []);
  const agents = useMemo(() => new Map((agentsQ.data ?? []).map((a) => [a.id, a])), [agentsQ.data]);

  const [nodes, setNodes, onNodesChange] = useNodesState<NodeData>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [rfi, setRfi] = useState<ReactFlowInstance | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const [input, setInput] = useState('');
  const [runId, setRunId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [runErr, setRunErr] = useState<string | null>(null);
  const [noKey, setNoKey] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const idSeq = useRef(0);

  // hydrate graph from the loaded workflow
  useEffect(() => {
    if (!wf.data) return;
    const g = wf.data.graph;
    setNodes(
      g.nodes.map((n) => ({
        id: n.id,
        type: 'agent',
        position: n.position ?? { x: 100, y: 100 },
        data: {
          label: n.label,
          role: n.role ?? agents.get(n.agent_id ?? '')?.role,
          kind: n.kind,
          agent_id: n.agent_id,
          tools: agents.get(n.agent_id ?? '')?.tools,
        },
      })),
    );
    setEdges(
      g.edges.map((e) => edgeFromModel(e)),
    );
  }, [wf.data, agents, setNodes, setEdges]);

  // live per-node status: color node border by latest step status for this run
  const liveStatuses = useMemo(() => {
    if (!runId) return {} as Record<string, string>;
    const steps = live.runSteps(runId);
    const byNode: Record<string, string> = {};
    for (const s of steps) byNode[s.node_id] = s.verdict === 'rejected' ? 'rejected' : s.status;
    return byNode;
  }, [runId, live]);

  useEffect(() => {
    setNodes((nds) => nds.map((n) => ({ ...n, data: { ...n.data, liveStatus: liveStatuses[n.id] } })));
  }, [liveStatuses, setNodes]);

  const runStatus = runId ? live.runStatus(runId) : null;

  const onConnect = useCallback(
    (c: Connection) => {
      const newEdge: Edge = {
        id: `e_${idSeq.current++}_${Date.now()}`,
        source: c.source!,
        target: c.target!,
        ...edgeStyle('always'),
        data: { when: 'always' as EdgeWhen },
        label: 'always',
      };
      setEdges((eds) => addEdge(newEdge, eds));
    },
    [setEdges],
  );

  // drag a role node from the palette
  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const agentId = e.dataTransfer.getData('agentId');
      if (!agentId || !rfi || !wrapRef.current) return;
      const agent = agents.get(agentId);
      if (!agent) return;
      const bounds = wrapRef.current.getBoundingClientRect();
      const position = rfi.project({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
      const nid = `n_${agent.role.toLowerCase()}_${idSeq.current++}`;
      setNodes((nds) =>
        nds.concat({
          id: nid,
          type: 'agent',
          position,
          data: {
            label: `${agent.name} · ${agent.role}`,
            role: agent.role,
            kind: 'agent',
            agent_id: agent.id,
            tools: agent.tools,
          },
        }),
      );
    },
    [rfi, agents, setNodes],
  );

  const setEdgeWhen = (edgeId: string, when: EdgeWhen) => {
    setEdges((eds) =>
      eds.map((e) =>
        e.id === edgeId ? { ...e, ...edgeStyle(when), label: when, data: { ...e.data, when } } : e,
      ),
    );
  };

  function currentGraph(): WorkflowGraph {
    const ns: WorkflowNode[] = nodes.map((n) => ({
      id: n.id,
      agent_id: n.data.agent_id,
      label: n.data.label,
      role: n.data.role,
      kind: n.data.kind,
      decision: roleClass(n.data.role) === 'reviewer' || roleClass(n.data.role) === 'editor',
      position: n.position,
    }));
    const es: WorkflowEdge[] = edges.map((e) => ({
      id: e.id,
      from: e.source,
      to: e.target,
      when: (e.data?.when as EdgeWhen) ?? 'always',
      label: typeof e.label === 'string' ? e.label : undefined,
    }));
    return { nodes: ns, edges: es };
  }

  async function save() {
    setSaveMsg(null);
    try {
      await api.updateWorkflow(id, { graph: currentGraph() });
      setSaveMsg('Saved.');
      setTimeout(() => setSaveMsg(null), 2000);
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : String(e));
    }
  }

  async function runWorkflow() {
    if (!input.trim()) {
      setRunErr('Enter a task input to run the workflow.');
      return;
    }
    setRunning(true);
    setRunErr(null);
    setNoKey(false);
    try {
      // persist any edits first so the run uses the current graph
      await api.updateWorkflow(id, { graph: currentGraph() });
      const { runId: newRun } = await api.runWorkflow(id, input);
      setRunId(newRun);
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) setNoKey(true);
      else setRunErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  // when finished, allow opening the run detail
  useEffect(() => {
    if (runId && runStatus && runStatus !== 'running') setRunning(false);
  }, [runId, runStatus]);

  if (wf.loading) return <div className="content"><div className="wrap"><Loading rows={5} /></div></div>;
  if (wf.error || !wf.data)
    return (
      <div className="content">
        <div className="wrap">
          <ErrorState message={wf.error ?? 'Workflow not found'} />
          <button className="btn" onClick={() => nav('/workflows')}>
            ← Back to workflows
          </button>
        </div>
      </div>
    );

  const data: Workflow = wf.data;
  const selEdge = edges.find((e) => e.id === selectedEdge);
  const liveSteps = runId ? live.runSteps(runId) : [];

  return (
    <div className="content flush">
      <div className="builder">
        {/* palette */}
        <div className="palette">
          <h4>Run</h4>
          <input
            className="input"
            placeholder="Task input…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            style={{ marginBottom: 'var(--sp-2)', fontSize: 'var(--fs-sm)' }}
          />
          <button className="btn primary" style={{ width: '100%' }} onClick={() => void runWorkflow()} disabled={running}>
            <IconPlay size={15} /> {running ? 'Running…' : 'Run workflow'}
          </button>
          {noKey && (
            <Banner kind="warn">
              No <span className="mono">OPENAI_API_KEY</span> set. Add it to <span className="mono">.env</span> to run.
            </Banner>
          )}
          {runErr && <ErrorState message={runErr} />}

          <h4>Drag agents onto canvas</h4>
          {(agentsQ.data ?? []).map((a: Agent) => (
            <div
              className="pal-item"
              key={a.id}
              draggable
              onDragStart={(e) => e.dataTransfer.setData('agentId', a.id)}
            >
              <span className={`dot ${live.agentStatus[a.id] ?? a.status}`} />
              {a.name} <span className="faint" style={{ marginLeft: 'auto' }}>{a.role}</span>
            </div>
          ))}

          <h4>Edge condition</h4>
          <div className="pal-item">
            <span className="dot ok" /> approved
          </div>
          <div className="pal-item">
            <span className="dot error" /> rejected
          </div>
          <div className="pal-item">
            <span className="faint">→</span> always
          </div>
          <div className="hint" style={{ marginTop: 'var(--sp-3)' }}>
            Drag a node onto the canvas, then drag port→port to draw an edge. Select an edge to set its condition.
          </div>
        </div>

        {/* canvas */}
        <div ref={wrapRef} style={{ position: 'relative' }} onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
          <div style={{ position: 'absolute', top: 'var(--sp-4)', left: 'var(--sp-4)', right: 'var(--sp-4)', zIndex: 5, display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
            <span className="topbar pill" style={{ background: 'var(--surface-1)' }}>
              <b style={{ color: 'var(--text)' }}>{data.name}</b> · <span className="mono">{data.id.slice(0, 10)}</span>
            </span>
            {runId && (
              <span className="topbar pill live">
                <span className={`dot ${runStatus === 'running' ? 'running' : runStatus ?? 'idle'}`} /> {runId.slice(0, 10)} · {runStatus ?? 'starting'}
              </span>
            )}
            <div style={{ flex: 1 }} />
            {saveMsg && <span className={`badge ${saveMsg === 'Saved.' ? 'ok' : 'error'}`}>{saveMsg}</span>}
            <button className="btn sm" onClick={() => void save()}>
              <IconCheck size={14} /> Save
            </button>
          </div>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={setRfi}
            nodeTypes={nodeTypes}
            onEdgeClick={(_, e) => setSelectedEdge(e.id)}
            onPaneClick={() => setSelectedEdge(null)}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#26303f" gap={22} />
            <Controls />
          </ReactFlow>
        </div>

        {/* inspector */}
        <div className="inspector">
          <h4>Selected edge</h4>
          {selEdge ? (
            <>
              <div className="field">
                <label>From → To</label>
                <input className="input" readOnly value={`${selEdge.source} → ${selEdge.target}`} />
              </div>
              <div className="field">
                <label>Condition</label>
                <select
                  className="select"
                  value={(selEdge.data?.when as EdgeWhen) ?? 'always'}
                  onChange={(e) => setEdgeWhen(selEdge.id, e.target.value as EdgeWhen)}
                >
                  <option value="always">always</option>
                  <option value="approved">approved</option>
                  <option value="rejected">rejected (feedback loop)</option>
                </select>
              </div>
              <button
                className="btn sm danger"
                onClick={() => {
                  setEdges((eds) => eds.filter((e) => e.id !== selEdge.id));
                  setSelectedEdge(null);
                }}
              >
                Delete edge
              </button>
            </>
          ) : (
            <div className="faint">Click an edge to edit its condition, or drag from a node's right port to another node to create one.</div>
          )}

          <div className="divider" />
          <h4>Reviewer verdict parse</h4>
          <div className="tl-body" style={{ fontSize: 'var(--fs-xs)' }}>
            Reviewer/editor output is scanned for <span className="mono" style={{ color: 'var(--accent-2)' }}>VERDICT: APPROVED|REJECTED</span> which drives the approved/rejected edges.
          </div>

          <div className="divider" />
          <h4>Live run (this graph)</h4>
          {!runId ? (
            <div className="faint">No active run. Enter input and click Run workflow.</div>
          ) : liveSteps.length === 0 ? (
            <div className="faint">Run {runId.slice(0, 8)} starting…</div>
          ) : (
            <>
              {liveSteps.map((s) => (
                <div className="list-row" key={s.id}>
                  <span className={`dot ${s.verdict === 'rejected' ? 'rejected' : s.status}`} />
                  <div className="meta">
                    <b>{s.label || s.node_id}</b>
                    <span>
                      {' '}
                      {s.verdict ? (
                        <span style={{ color: s.verdict === 'approved' ? 'var(--ok)' : 'var(--err)' }}>{s.verdict}</span>
                      ) : (
                        s.status
                      )}
                    </span>
                  </div>
                </div>
              ))}
              <button className="btn sm" style={{ width: '100%', marginTop: 'var(--sp-2)' }} onClick={() => nav(`/runs/${runId}`)}>
                Open run detail →
              </button>
            </>
          )}
          {runStatus && runStatus !== 'running' && (
            <Badge status={runStatus} dot>
              run {runStatus}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- edge helpers ---------------------------------------------------------

function edgeStyle(when: EdgeWhen): Partial<Edge> {
  return {
    animated: when === 'rejected',
    style: {
      stroke: EDGE_COLOR[when],
      strokeWidth: when === 'always' ? 2 : 2.5,
      strokeDasharray: when === 'rejected' ? '7 5' : undefined,
    },
    markerEnd: { type: 'arrowclosed' as never, color: EDGE_COLOR[when] },
    labelStyle: { fill: EDGE_COLOR[when], fontWeight: 600 },
  };
}

function edgeFromModel(e: WorkflowEdge): Edge {
  return {
    id: e.id,
    source: e.from,
    target: e.to,
    label: e.label ?? e.when,
    data: { when: e.when },
    ...edgeStyle(e.when),
  };
}
