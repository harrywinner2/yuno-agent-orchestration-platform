# Yuno Orchestrator — Demo Script (~5 minutes)

Narration beats are separated by blank lines (this file feeds `scripts/tts.py`). Stage directions
in _italics_ / HTML comments are not narrated. Record the matching screen for each beat.

<!-- SETUP: app running on http://localhost:8787 with OPENAI_API_KEY set and a Telegram bot bound to Scout (or Atlas). Have Telegram open on a phone/desktop beside the browser. -->

## 1 — What this is

This is the Yuno Agent Orchestration Platform. You create AI agents, configure how they think and
what they're allowed to do, wire them into workflows, and they execute real tasks together — calling
tools, messaging each other, and reaching a conclusion. One of them you can talk to from Telegram.

<!-- Show the Dashboard: metrics row, agent status grid, empty-ish live feed. -->

## 2 — The agents

Here are our agents. Each one has a role, a model, a tool allowlist, and a channel. Let's open Atlas,
our Coder.

<!-- Click Agents, then Atlas. -->

## 3 — Configuration depth

Everything about an agent is configurable. Its identity and system prompt. The exact tools it can
touch. Schedules that wake it on a cron or interval. Persistent memory it carries across sessions.
Skills — named procedures. Interaction rules for what it can do on its own versus what needs approval.
And guardrails: a cost cap, a per-run call limit, and blocked actions. This is the configurability the
whole platform is built around.

<!-- Click through the editor tabs: Identity, Tools, Schedules, Memory, Skills, Interaction rules, Guardrails. -->

## 4 — The workflow

Now the orchestration. This is the Dev Pipeline. It's a graph, not hardcoded logic. Atlas the Coder
writes code and hands it to Sentinel the Reviewer. If Sentinel approves, it goes to Forge to deploy.
If Sentinel rejects, the work loops straight back to Atlas with feedback. You can rewire any of this
by dragging nodes and edges.

<!-- Open Workflows -> Dev Pipeline. Point at the green approve edge to Forge and the dashed red reject edge looping back to Atlas. -->

## 5 — Run it

Let's give it a real task: write a Python function for the nth Fibonacci number, with input
validation. I'll run the workflow and switch to the live view.

<!-- Click Run, type the task, submit. -->

## 6 — Agents actually working

Watch the nodes light up as each agent takes its turn. Atlas is writing and saving code with a real
file-write tool. Now Sentinel is reviewing it. This first pass is rejected — see the edge fire back to
Atlas with specific feedback. Atlas revises. Sentinel approves the second version. Forge deploys. The
whole exchange — every handoff between agents — is streaming in live and being persisted.

<!-- Show the run detail / live overlay: step timeline, the rejected verdict, the loop, then approved, then deploy. -->

## 7 — The trail

Here's the full run afterward: each step with its input and output, the tool calls the agents made,
the reject-then-approve verdicts, tokens and estimated cost, and the complete inter-agent message
trail. Nothing here is faked — it's what the runtime actually did.

<!-- Scroll the Run detail page: steps, tool calls, messages, cost. -->

## 8 — Talking to an agent from Telegram

The last piece: a human in the loop. One agent is connected to Telegram. I'll send it a message from
the phone right now.

<!-- Switch to Telegram. Type: "Hey — what did the dev pipeline just ship, and can you summarize the Fibonacci solution?" -->

## 9 — A real response

And it replies — using its own personality, its memory, and its tools. That inbound message and the
agent's reply show up in the platform's live monitoring and message trail too, right alongside the
agent-to-agent traffic.

<!-- Show the Channels screen / Messages trail with the Telegram exchange appearing live. -->

## 10 — Wrap

So: configurable agents on a real runtime, collaborating through a graph-defined workflow with a
working feedback loop, a human reachable through Telegram, and everything persisted and monitored live.
That's the end-to-end loop. Thanks for watching.

<!-- End on the Dashboard showing the completed run and updated cost. -->
