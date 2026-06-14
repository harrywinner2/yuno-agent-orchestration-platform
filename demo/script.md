# Yuno Orchestrator — Detailed Demo Script (~5.5–6 min)

Beats separated by blank lines (feeds scripts/tts.py). Each beat maps by id to a captured
screen/clip. This is the long, detailed walkthrough of the live deployed app.

<!-- 1 dashboard -->
Welcome to the Yuno Agent Orchestration Platform. This is a live, deployed system where you
create AI agents, configure exactly how they behave, connect them into collaborative workflows,
and watch them carry out real tasks together — calling tools, messaging one another, and even
talking to a human over Telegram. Everything you'll see is running on a real backend, not a mockup.
This dashboard is the control room: agents online, active runs, messages today, and estimated cost
— all updating live over a WebSocket.

<!-- 2 settings -->
A quick word on the architecture, because it drives everything. There are three clean layers: the
web UI you're looking at, the agent runtime, and the persistence layer. The runtime sits behind a
single adapter interface. Our chosen engine is OpenCode; when its server isn't reachable, the
platform automatically falls back to a direct OpenAI runtime — same interface, no code changes. The
Settings screen shows which engine is configured versus active, the default models, and whether the
provider keys are present — note it only ever shows whether a key is set, never the value itself.

<!-- 3 agents -->
Here's the agent roster. Each agent has a role, a model, a tool allowlist, and any channels it's
connected to. The colored avatars are role accents — purple for the coder, amber for the reviewer,
green for the deployer, and so on. Status dots show whether each one is idle, running, or in error,
and they pulse in real time as agents wake up and work.

<!-- 4 agentnew -->
Creating an agent is fully supported from the UI — full create, edit, and delete. You give it a
name, a role, the model it should use, and a system prompt that defines its personality and
expertise. But identity is only the beginning. The real power is in how deeply you can configure
each agent — let's walk through every dimension on this fully-loaded analyst agent.

<!-- 5 identity -->
First, identity: the name, role, model, and the system prompt that shapes how the agent thinks and
responds. This is where personality lives.

<!-- 6 tools -->
Tools: each agent gets an explicit allowlist of capabilities. Web search, HTTP fetch, a calculator,
file writing, a sandboxed shell, and agent-to-agent messaging. The agent can only ever use the
tools you've granted here — nothing more.

<!-- 7 memory -->
Memory: persistent facts and preferences the agent carries across every session. This agent
remembers who it works for, the domain it covers, and the tone to write in. That memory is injected
into every turn, so the agent stays consistent over time.

<!-- 8 schedules -->
Schedules: cron jobs or fixed intervals that wake the agent on its own to do work — like posting a
morning brief every day at nine, or polling hourly for model releases. This is what makes agents
proactive rather than purely reactive.

<!-- 9 skills -->
Skills: reusable, named procedures that chain several tools into a repeatable play. Here, a market
scan and a fact-check — each a defined sequence of steps the agent can follow on demand.

<!-- 10 rules -->
Interaction rules decide what the agent may do autonomously versus what needs a human to approve.
Search and fetch run automatically here, but sending messages to other agents is set to require
approval — a simple, powerful guardrail on autonomy.

<!-- 11 guardrails -->
And guardrails put hard limits on every run: a maximum cost in dollars, a cap on the number of tool
calls, and a list of outright blocked actions. Together these dimensions — identity, tools, memory,
schedules, skills, rules, and guardrails — are what let you shape an agent precisely.

<!-- 12 runonce -->
You can run any single agent on its own to test it. I'll give this coder agent a quick task. It
calls a real tool, does the work, and returns the result — and notice we track the exact tokens in
and out plus the estimated cost for that turn. This is a real model call against a real runtime.

<!-- 13 workflows -->
Now the orchestration. Workflows connect agents into a pipeline. The platform ships with loadable,
editable templates — a development pipeline and a research pipeline — so you can go from zero to a
working multi-agent workflow in seconds, then customize.

<!-- 14 builder -->
This is the visual workflow builder. It's a real graph, not hardcoded logic. The Coder hands work
to the Reviewer; if the Reviewer approves, the green edge sends it to the Deployer; if it rejects,
the dashed red edge loops the work straight back to the Coder with feedback. You can drag nodes,
draw new connections, and change any edge's condition. The feedback loop is data you can edit, not
code you have to rewrite.

<!-- 15 liverun -->
Let's run it on a real task and watch the platform live. As the workflow executes, agent statuses
flip to running, the activity feed streams every step, inter-agent messages appear, and the cost
ticks up — all in real time, pushed over the WebSocket. This is genuine live monitoring of agents
actually working.

<!-- 16 rejectloop -->
Here's the moment that matters. The Coder wrote a median function and handed it to the Reviewer. The
Reviewer rejected it — verdict rejected — with specific, actionable feedback: it was mutating the
caller's input list. That rejection fires the feedback edge, and the work loops back to the Coder.
This is the configurable feedback loop doing real work.

<!-- 17 approve -->
The Coder revises based on that feedback and resubmits. This time the Reviewer approves — verdict
approved — and the workflow advances down the green edge to the Deployer, which ships it and reports
a deployment summary. Reject, revise, approve, deploy: a complete autonomous cycle that reached a
real conclusion.

<!-- 18 rundetail -->
The full run is captured in detail: every step in order, each agent's input and output, the tools
they called, the approved-and-rejected verdicts, and the tokens and cost for the whole run. Nothing
here is staged — it's exactly what the runtime did, persisted for inspection.

<!-- 19 messages -->
Every message between agents is persisted, too. The message trail shows the complete conversation —
each handoff from one agent to the next, filterable by agent-to-agent traffic or by external
channel. This is the durable record of how the work actually flowed.

<!-- 20 telegram -->
Finally, the human in the loop. One agent is connected to Telegram. I sent it a real message from
the Telegram app, and it replied — using its own personality, memory, and tools — even saving a
file as part of its answer. That whole exchange streams into the platform's live monitoring and the
message trail, right next to the agent-to-agent traffic.

<!-- 21 dashboard2 -->
And we're back at the dashboard, now reflecting everything that just happened: the completed run,
the messages, and the updated cost — the whole system observable in one place, in real time.

<!-- 22 wrap -->
So that's Yuno: agents you can configure across seven dimensions, running on a real runtime,
collaborating through an editable graph with a working feedback loop, reachable by a human over
Telegram, with everything persisted and monitored live. Thanks for watching.
