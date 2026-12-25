# Brief and decision

What we were asked, and what we decided. The solution itself is in the repository root.

| File | What it is |
|---|---|
| `BRIEF.md`, `BRIEF.pdf` | The task as received |
| `CLIENT_NOTES.md` | What the client said, in their own words |
| `API.md` | The API contract for the first piece |
| `DECISION.md` | Part 1: the route we recommend, the comparison, the plan and the cost |
| `SUGGESTED_SOLUTION.pdf` | The architecture diagram |
| `EXPERIMENT_OPENCLAW.md`, `experiment/` | The experiment that tried to break the decision: commands, output, raw logs |
| `NOTES.md` | Questions for the client and the assumptions used meanwhile |
| `*_UKR.*` | Ukrainian copies |

`fixtures/`, `smoke/` and `stub-model/` stay in the repository root, because `docker compose up` and `node smoke/smoke.mjs http://localhost:8080` use them from there.
