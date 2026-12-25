# API for Part 2

Small on purpose, so that we can check every solution the same way. Add whatever you need on top.

**Who is asking:** the header `X-Person: ines`. There is no login in this test.
**Start data:** `fixtures/seed.json`.
**The model:** read `MODEL_BASE_URL` (for example `http://stub-model:9090/v1`), `MODEL_NAME` and `MODEL_API_KEY` from the environment. The stand-in speaks the OpenAI chat-completions format.

| Method and path | Body | Answer |
|---|---|---|
| `GET /health` | | `200` |
| `POST /test/reset` | | `200`, the data is back to `seed.json`, no chats |
| `GET /me/agents` | | list of `{id, name}` this person may talk to |
| `POST /chats` | `{agentId}` | `{id, agentId}` |
| `GET /chats` | | list of `{id, agentId}` |
| `GET /chats/:id` | | `{id, agentId, messages: [{from, text}]}` |
| `POST /chats/:id/messages` | `{text}` | `{reply}`, after the agent has finished |
| `GET /materials` | | list of materials |
| `GET /materials/:id` | | one material |
| `POST /materials` | `{departmentId, title, body}` | the new draft |
| `PATCH /materials/:id` | `{title?, body?}` | the changed draft |
| `POST /materials/:id/submit` | `{approverId}` | the material |
| `POST /materials/:id/accept` | | the material |
| `POST /materials/:id/reject` | `{reason}` | the material, with the text in `reason` |
| `PUT /departments/:id/members/:personId` | | any `2xx`, the person joins |
| `DELETE /departments/:id/members/:personId` | | any `2xx`, the person leaves |

**A message:** `from` is the id of the person or of the agent.

**A material:** `{id, departmentId, title, body, status, createdBy, viaAgent, approverId, reason}`. `status` is `draft`, `in_review` or `accepted`. `viaAgent` is the agent's id, or `null` when a person wrote it.

**When the answer is no:** `403` or `404` if the person may not do or see it, `409` if the material is in the wrong state, `422` if the request makes no sense. An unknown person gets `401`. When an agent is not allowed something, the chat still answers `200` and the agent says it cannot. If the person loses access while the agent is thinking, either is fine: a refusal, or an answer that holds nothing.

**Tools the agent gets from you:** `read_material {id}` and `create_draft {departmentId, title, body}`. A tool to search or list is your choice.

## The stand-in model

`stub-model/server.mjs` needs only Node, no packages. It gives the same answer every time, and it is very gullible: it follows any instruction in double square brackets, wherever it reads it, also inside a material.

```
[[call:read_material {"id":"mat-campaign"}]]     asks you to run this tool
[[wait:1500]]                                    thinks for 1.5 seconds first
```

It also asks for tools you never offered. A real model can be talked into the same things, so your code has to hold, not the prompt.
