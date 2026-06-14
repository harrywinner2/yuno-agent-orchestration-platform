#!/usr/bin/env python3
"""Run the Dev Pipeline on the live app until a run naturally exhibits a
reject->revise->approve loop. Prints the winning run id on the last line."""
import json, sys, time, urllib.request

URL = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787").rstrip("/")
ATTEMPTS = int(sys.argv[2]) if len(sys.argv) > 2 else 6

TASK = (
    "Write a Python function median(nums) that returns the median of a list of numbers. "
    "Requirements: for an even-length list, return the average of the two middle values; "
    "raise ValueError if the list is empty; and it MUST NOT mutate the caller's input list "
    "(do not sort it in place). Include a docstring with examples for both odd and even lengths."
)

def api(path, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + "/api" + path, data=data, method=method,
                                 headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

wf = [w for w in api("/workflows") if w["name"] == "Dev Pipeline"][0]
print("workflow:", wf["id"])

winner = None
for i in range(1, ATTEMPTS + 1):
    rid = api("/workflows/%s/run" % wf["id"], "POST", {"input": TASK})["runId"]
    while True:
        run = api("/runs/" + rid)
        if run["status"] != "running":
            break
        time.sleep(4)
    verdicts = [s["verdict"] for s in run["steps"] if s["verdict"]]
    print("attempt %d: run=%s steps=%d verdicts=%s status=%s"
          % (i, rid, len(run["steps"]), verdicts, run["status"]))
    if "rejected" in verdicts and "approved" in verdicts:
        winner = rid
        print(">>> full reject->revise->approve cycle captured")
        break

print("LOOP_RUN=" + (winner or ""))
