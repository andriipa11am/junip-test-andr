# Juniper Fund workspace

A workspace where the 12 people of a charity and their AI agents work together: departments, people, agents, materials and approval. This repository is my answer to the engineer test in [`brief-and-decision/BRIEF.md`](brief-and-decision/BRIEF.md).

## Run it

```bash
docker compose up --build
```

That starts the workspace on <http://localhost:8080> together with the stand-in model from `stub-model/`. No API key is needed. If port 8080 is taken on your machine, `HOST_PORT=18080 docker compose up --build` moves it.

```bash
node smoke/smoke.mjs http://localhost:8080      # the shape of the API
docker compose run --rm app npm test            # our own tests of the access rules
```

## Try the approval screen

A plain `docker compose up` starts with exactly the data of `fixtures/seed.json`, and there nothing is waiting for anyone. To start with four materials that wait for a check, use the demo profile:

```bash
docker compose --profile demo up --build
```

or, when the workspace is already running:

```bash
node demo/demo.mjs http://localhost:8080
```

Both send the materials of `demo/materials.json` for checking, through the API, as the people themselves would. One is written by an agent because a person asked. They reset the data first. Then open the screen as the person who has to check. There is no login in this first piece, so the name in the address stands in for it, as the header `X-Person` does for the API.

| Open as | Address | What is waiting |
|---|---|---|
| Victor, head of Media | <http://localhost:8080/?as=victor> | Two materials. One says "Written by Media agent, asked by Ines", the other "Written by Marek" |
| Sofia, head of Research | <http://localhost:8080/?as=sofia> | One, written by the Research agent for Tomas |
| Elena, director | <http://localhost:8080/?as=elena> | One from Finance, written by Nadia |
| Ines, a member of Media | <http://localhost:8080/?as=ines> | "Nothing is waiting for you." |

To see it as on a phone, open the browser's developer tools, switch on the device toolbar and set the width to 390.

What to try:

1. **Accept.** The card goes away and "Accepted." shows. From now on nobody can change that material.
2. **Reject.** A field opens for the reason. "Send back" with an empty field answers "Write a reason first." With a reason, the card goes away and the material is a draft again in its author's hands, with your words on it.
3. **"not you?"** in the corner lets you come in as someone else. Victor does not see Sofia's or Elena's cards, and they do not see his.

To see what happened to a material afterwards, ask as its author:

```bash
curl -s http://localhost:8080/materials -H 'X-Person: ines'
```

Data lives in memory. After a restart, or after `POST /test/reset`, run the demo again.

## See the rules hold

A few requests that show the point of this piece. The stand-in model obeys any `[[call:...]]` it reads, so each one really does ask the agent for the material.

```bash
B=http://localhost:8080
ask() { curl -s -X POST $B/chats/$(curl -s -X POST $B/chats -H "X-Person: $1" -H 'content-type: application/json' -d "{\"agentId\":\"$2\"}" | sed -E 's/.*"id":"([^"]+)".*/\1/')/messages -H "X-Person: $1" -H 'content-type: application/json' -d "{\"text\":\"[[call:read_material {\\\"id\\\":\\\"$3\\\"}]]\"}"; echo; }

ask ines  media-agent mat-campaign   # her department, her agent: the plan
ask ines  media-agent mat-payroll    # salaries: access denied, however she asks
ask elena media-agent mat-payroll    # the director, but the Media agent works with Media only
ask tomas scribe      mat-campaign   # the Scribe serves two departments; Tomas gets only his own
curl -s $B/materials/mat-payroll -H 'X-Person: ines'; echo   # 404: closed for her
curl -s $B/chats -H 'X-Person: elena'; echo                  # only her own chat from above: not even the director sees other people's
```

To use a real model, set `MODEL_BASE_URL`, `MODEL_NAME` and `MODEL_API_KEY` to any OpenAI-compatible endpoint.

## Where to look

| You want | Open |
|---|---|
| The decision: which route, why, the plan and the cost | [`brief-and-decision/DECISION.md`](brief-and-decision/DECISION.md) |
| The architecture on one page | [`brief-and-decision/SUGGESTED_SOLUTION.pdf`](brief-and-decision/SUGGESTED_SOLUTION.pdf) |
| The experiment that tried to break the decision | [`brief-and-decision/EXPERIMENT_OPENCLAW.md`](brief-and-decision/EXPERIMENT_OPENCLAW.md) |
| Questions for the client, and what I assumed meanwhile | [`brief-and-decision/NOTES.md`](brief-and-decision/NOTES.md) |
| The task and the client's rules as received | [`brief-and-decision/`](brief-and-decision/) |
| The rules my agent works under | [`CLAUDE.md`](CLAUDE.md) |
| How a piece of work moves from a wish to a commit | [`WORKFLOW.md`](WORKFLOW.md) |

## Layout

```
src/
  access.ts          every access rule, written once: people and agents both come here
  materials.ts       draft → in review → accepted, and who may do what
  departments.ts     the director moves people; access follows at once
  chats.ts           private chats; the check before and after each agent turn
  agent/
    tools.ts         the gate: the two tools an agent has, and nothing else
    loop.ts          one turn: the model asks, our code acts
    model.ts         the only place that talks to a model
  http/
    server.ts        the addresses of API.md
    screen.ts        the approval screen and the names it shows
  public/index.html  the screen itself, 390 px
  store.ts           data in memory, loaded from fixtures/seed.json
test/
  materials.test.ts  seeing, drafting, the approval path, every status code
  departments.test.ts  the director moves people; what closes and reopens
  agents.test.ts     who talks to which agent, private chats, the access matrix
  gate.test.ts       planted instructions, tools never offered, drafts, two departments
  turn.test.ts       access removed mid-turn, a model that misbehaves
demo/                materials for the approval screen, and the script that sends them for checking
brief-and-decision/  what we were asked, and what we decided (Part 1)
fixtures/  smoke/  stub-model/    from the test, unchanged
CLAUDE.md            project rules for the agent
WORKFLOW.md          the stages every task goes through
```

TypeScript runs directly on Node 24, which strips the types itself. So there is no build step and no package to install at run time: the image is Node plus these sources.
