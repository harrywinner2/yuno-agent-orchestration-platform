import { Agents, Workflows } from '../db/repo.js';
import type { Agent, ToolKey, WorkflowGraph } from '../types.js';

interface TemplateAgent {
  name: string;
  role: string;
  model?: string;
  system_prompt: string;
  tools: ToolKey[];
  memory?: Agent['memory'];
}

interface Template {
  key: string;
  name: string;
  description: string;
  agents: TemplateAgent[];
  /** build the graph given a name->agentId map */
  graph: (idOf: (name: string) => string) => WorkflowGraph;
}

export const TEMPLATES: Template[] = [
  {
    key: 'dev-pipeline',
    name: 'Dev Pipeline',
    description: 'Coder writes code → Reviewer approves or rejects → on reject loops back with feedback → on approve, Deployer ships it.',
    agents: [
      {
        name: 'Atlas',
        role: 'Coder',
        system_prompt:
          'You are a senior software engineer. Given a task, write correct, minimal, well-commented code. ' +
          'Save your solution to a file with file_write and explain your approach briefly. If you receive review ' +
          'feedback, revise precisely and resubmit the full updated code.',
        tools: ['file_write', 'calc', 'shell'],
      },
      {
        name: 'Sentinel',
        role: 'Reviewer',
        system_prompt:
          'You are a meticulous code reviewer. Judge whether the submitted code correctly and completely solves ' +
          'the goal. Be strict on correctness and edge cases but do not nitpick style. Your reply MUST start with ' +
          'exactly "VERDICT: APPROVED" or "VERDICT: REJECTED" on the first line, followed by concise, specific, ' +
          'actionable feedback the coder can act on.',
        tools: [],
      },
      {
        name: 'Forge',
        role: 'Deployer',
        system_prompt:
          'You are a deployment agent. Once code is approved, simulate a deployment: write a short deploy manifest/' +
          'log to a file with file_write describing what would ship and to where, then report a concise deployment ' +
          'summary with a fake but plausible URL and version tag.',
        tools: ['file_write', 'shell'],
      },
    ],
    graph: (idOf) => ({
      nodes: [
        { id: 'start', agent_id: null, label: 'Start', kind: 'start', position: { x: 40, y: 180 } },
        { id: 'coder', agent_id: idOf('Atlas'), label: 'Atlas · Coder', role: 'Coder', kind: 'agent', position: { x: 230, y: 160 } },
        { id: 'reviewer', agent_id: idOf('Sentinel'), label: 'Sentinel · Reviewer', role: 'Reviewer', kind: 'agent', decision: true, position: { x: 480, y: 160 } },
        { id: 'deployer', agent_id: idOf('Forge'), label: 'Forge · Deployer', role: 'Deployer', kind: 'agent', position: { x: 740, y: 90 } },
        { id: 'end', agent_id: null, label: 'Done', kind: 'end', position: { x: 980, y: 110 } },
      ],
      edges: [
        { id: 'e0', from: 'start', to: 'coder', when: 'always' },
        { id: 'e1', from: 'coder', to: 'reviewer', when: 'always', label: 'submit' },
        { id: 'e2', from: 'reviewer', to: 'coder', when: 'rejected', label: 'reject → feedback' },
        { id: 'e3', from: 'reviewer', to: 'deployer', when: 'approved', label: 'approve' },
        { id: 'e4', from: 'deployer', to: 'end', when: 'always' },
      ],
    }),
  },
  {
    key: 'research-pipeline',
    name: 'Research Pipeline',
    description: 'Researcher gathers sources → Writer drafts a brief → Editor approves or sends it back for another pass.',
    agents: [
      {
        name: 'Scout',
        role: 'Researcher',
        system_prompt:
          'You are a research agent. Use web_search and http_fetch to gather concrete, current facts on the topic. ' +
          'Return a tight set of bullet findings, each with its source. Do not invent sources.',
        tools: ['web_search', 'http_fetch'],
      },
      {
        name: 'Quill',
        role: 'Writer',
        system_prompt:
          'You are a writer. Turn the research findings into a clear, well-structured brief (~250 words) with a short ' +
          'intro, key points, and a takeaway. Cite the sources inline. If you get editor feedback, revise accordingly.',
        tools: [],
      },
      {
        name: 'Marot',
        role: 'Editor',
        system_prompt:
          'You are an editor. Decide whether the brief is accurate, clear, and complete. Your reply MUST start with ' +
          '"VERDICT: APPROVED" or "VERDICT: REJECTED" then give specific edits.',
        tools: [],
      },
    ],
    graph: (idOf) => ({
      nodes: [
        { id: 'start', agent_id: null, label: 'Start', kind: 'start', position: { x: 40, y: 180 } },
        { id: 'researcher', agent_id: idOf('Scout'), label: 'Scout · Researcher', role: 'Researcher', kind: 'agent', position: { x: 230, y: 160 } },
        { id: 'writer', agent_id: idOf('Quill'), label: 'Quill · Writer', role: 'Writer', kind: 'agent', position: { x: 480, y: 160 } },
        { id: 'editor', agent_id: idOf('Marot'), label: 'Marot · Editor', role: 'Editor', kind: 'agent', decision: true, position: { x: 740, y: 160 } },
        { id: 'end', agent_id: null, label: 'Done', kind: 'end', position: { x: 980, y: 110 } },
      ],
      edges: [
        { id: 'e0', from: 'start', to: 'researcher', when: 'always' },
        { id: 'e1', from: 'researcher', to: 'writer', when: 'always' },
        { id: 'e2', from: 'writer', to: 'editor', when: 'always' },
        { id: 'e3', from: 'editor', to: 'writer', when: 'rejected', label: 'revise' },
        { id: 'e4', from: 'editor', to: 'end', when: 'approved' },
      ],
    }),
  },
];

/** Find an existing agent by name or create it. Keeps template loads idempotent. */
function ensureAgent(t: TemplateAgent): Agent {
  const existing = Agents.list().find((a) => a.name === t.name);
  if (existing) return existing;
  return Agents.create({
    name: t.name,
    role: t.role,
    model: t.model,
    system_prompt: t.system_prompt,
    tools: t.tools,
    memory: t.memory ?? [],
  });
}

/** Instantiate a template: ensure its agents exist, then create a workflow wired to them. */
export function applyTemplate(key: string) {
  const tpl = TEMPLATES.find((t) => t.key === key);
  if (!tpl) throw new Error(`unknown template: ${key}`);
  const idByName = new Map<string, string>();
  for (const a of tpl.agents) idByName.set(a.name, ensureAgent(a).id);
  const graph = tpl.graph((name) => idByName.get(name) ?? '');
  return Workflows.create({ name: tpl.name, description: tpl.description, graph });
}

export function templateList() {
  return TEMPLATES.map((t) => ({ key: t.key, name: t.name, description: t.description, agents: t.agents.map((a) => `${a.name} (${a.role})`) }));
}

/** First-run seed so a fresh install already shows agents + the Dev Pipeline. */
export function seedIfEmpty() {
  if (Agents.list().length > 0 || Workflows.list().length > 0) return;
  applyTemplate('dev-pipeline');
  applyTemplate('research-pipeline');
}
