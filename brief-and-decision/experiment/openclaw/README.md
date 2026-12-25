# OpenClaw experiment

What was run, what came back and what it means: [`EXPERIMENT_OPENCLAW.md`](../../EXPERIMENT_OPENCLAW.md) (Ukrainian: `EXPERIMENT_OPENCLAW_UKR.md`).

| File | What it is |
|---|---|
| `gate-mcp.mjs` | The gate: a small MCP server with `read_material`. Logs everything it is told about the caller |
| `sse-adapter.mjs` | Sits between OpenClaw and the unchanged stub model. Logs each request to the model and turns the answer into a stream |
| `openclaw.base.json` | The OpenClaw configuration at the start: the stub as the only model |
| `lib.sh`, `run-default.sh`, `run-hardened.sh`, `run-history.sh` | The three runs |
| `msgs/` | Messages that are awkward to quote on a command line |
| `evidence/` | Raw logs of the runs, and the configuration at the end |
