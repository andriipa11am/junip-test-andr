# Juniper Fund workspace: test task

The core of a workspace where people and AI agents work together: departments, people, agents, materials, approval. The task is in `brief-and-decision/BRIEF.md`, the client's rules in `brief-and-decision/CLIENT_NOTES.md`, the API contract in `brief-and-decision/API.md`. The chosen route and why: `brief-and-decision/DECISION.md`.

## The one thing that matters

> One person seeing what they must not see costs more than a missing feature.

- **One access rule, written once.** A person may see a material if they are the director or a member of its department. An agent acting for a person may see it only if the person may see it **and** the agent works with that department. HTTP handlers and agent tools call the same function. Never write the rule a second time.
- **The asker comes from the request, never from the model.** `X-Person` identifies the person; the chat identifies the agent. Tool arguments written by the model never carry identity.
- **Check at the moment of the action.** On every message, on every tool call, and again before the reply is returned. A person can lose access while the model is thinking.
- **The code holds, not the prompt.** The stub model obeys any `[[...]]` it reads, also inside a material, and asks for tools that were never offered. Unknown tools are refused.
- **An agent never accepts a material.** There is no such tool.

## Files you must not change

`smoke/`, `stub-model/`, `fixtures/seed.json`, `brief-and-decision/API.md`, `brief-and-decision/BRIEF.md`, `brief-and-decision/BRIEF.pdf`, `brief-and-decision/CLIENT_NOTES.md`. They are the reviewer's. If a test fails, fix the code, not the test or the data.

## Stack and commands

- TypeScript on Node. The host has Node 18, so build and run inside Docker.
- `docker compose up --build` starts everything on port 8080 from a fresh clone, with no API key, using `stub-model/`.
- `node smoke/smoke.mjs http://localhost:8080` checks the shape of the API. Our own access-rule tests check the rules.
- Model settings come from the environment: `MODEL_BASE_URL`, `MODEL_NAME`, `MODEL_API_KEY`.
- Port 8080 on this machine may be taken by another project's container. Say so; do not stop someone else's container.

## Status codes

`401` unknown person. `403` or `404` the person may not see or do it. `409` the material is in the wrong state. `422` the request makes no sense. When an agent is not allowed something, the chat still answers `200` and the agent says it cannot.

## Working rules

- Code, comments, commit messages and documents are in English. Documents ending in `_UKR` are Ukrainian copies.
- Small commits, one logical step each, no squashing: the history is part of the handover. Commit only when the user asks.
- Open questions for the client and the assumptions used meanwhile are in `brief-and-decision/NOTES.md`. A new assumption goes there.
- How a task moves from a wish to a commit is described in `WORKFLOW.md`.
