#!/usr/bin/env python3
"""Create one fully-configured demo agent so every config tab has real content
to show in the walkthrough. Idempotent-ish: prints the agent id on the last line."""
import json, sys, urllib.request

URL = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787").rstrip("/")

def api(path, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + "/api" + path, data=data, method=method,
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

NAME = "Nova"
existing = [a for a in api("/agents") if a["name"] == NAME]
agent = {
    "name": NAME,
    "role": "Research Analyst",
    "model": "gpt-4o-mini",
    "system_prompt": (
        "You are Nova, a sharp research analyst. You gather facts with your tools, separate signal "
        "from noise, and answer concisely with sources. You are upbeat but precise, and you never "
        "invent citations."
    ),
    "tools": ["web_search", "http_fetch", "calc", "send_message"],
    "memory": [
        {"key": "owner", "value": "Harry — prefers concise, bulleted briefs", "kind": "preference"},
        {"key": "domain", "value": "AI agent infrastructure and developer tooling", "kind": "fact"},
        {"key": "tone", "value": "Confident, plain-English, no hype", "kind": "preference"},
    ],
    "skills": [
        {"name": "market_scan", "description": "Survey a topic and return a sourced brief",
         "steps": ["web_search the topic", "http_fetch the 2 best sources", "synthesize 5 bullet findings with links"]},
        {"name": "fact_check", "description": "Verify a claim against primary sources",
         "steps": ["web_search the claim", "http_fetch the primary source", "state verdict + evidence"]},
    ],
    "schedules": [
        {"id": "sch_daily", "kind": "cron", "expr": "0 9 * * *", "task": "Post a 3-bullet morning brief on AI agent news.", "enabled": True},
        {"id": "sch_poll", "kind": "interval", "expr": "3600", "task": "Check for major model releases and summarize.", "enabled": False},
    ],
    "rules": [
        {"action": "web_search", "mode": "auto"},
        {"action": "http_fetch", "mode": "auto"},
        {"action": "send_message", "mode": "approval"},
    ],
    "guardrails": {"max_cost_usd": 0.25, "max_calls_per_run": 5, "blocked_actions": ["shell", "file_write"]},
}

if existing:
    a = api("/agents/" + existing[0]["id"], "PATCH", agent)
    print("updated existing demo agent")
else:
    a = api("/agents", "POST", agent)
    print("created demo agent")
print("AGENT_ID=" + a["id"])
