# Decision: build a thin core of our own

**We drop OpenClaw as the base and build a small core in TypeScript on a model SDK.** The core owns the things where a mistake means someone sees what they must not: people and departments, chats, materials, approval, and the gate every agent action passes through. Everything else we take ready-made, and later. Part 2 is this core as it stands, with the stub model and no sign-in, so nothing has to move. Diagram: `SUGGESTED_SOLUTION.pdf`.

The core has two layers:

1. **The door**, on every message: who is asking, and may this person talk to this agent. A personal assistant answers its owner only.
2. **The gate**, on every tool call and again before the reply goes out: the person may see the department **and** the agent works with that department. One rule for people and agents. The model only asks; our code acts.

## Why it fits their setup

- **Two model vendors, and they want to keep the choice.** The core talks to a model through one standard interface, so a vendor is a line of configuration, per agent if they wish.
- **Personal data stays in the EU.** Chats, materials and the access log sit in our own database, on a server we choose.
- **Files live on Google Drive.** A fork: either the agent reads Drive as the person who asks and Google decides, or our server reads all of Drive through one service account and our gate decides. **I choose our gate.** Elena moves people between departments on our page. If Google decided, she would have to repeat every move in Drive's sharing settings, or the two would disagree. With one gate, a move closes the chats, the materials and the files at the same moment. The price: that account reads everything, so its key is our most guarded secret, and we import today's Drive rights once and push later changes back to Google.

## The routes compared

| | **A. Own core on a model SDK** (recommended) | **B. Stay on OpenClaw** | **C. Hybrid: OpenClaw in front, our gate behind** | **D. Other platform: Open WebUI** |
|---|---|---|---|---|
| Access rules as Elena said them | Yes, one rule in our code | No. Its documentation says people sharing an agent are not isolated | Partly, see the experiment | Partly. Users and groups, but no agent limited to a department |
| Chats close when a person leaves | Yes, the chats are ours | No | No, they stay in OpenClaw | Needs a patch |
| One engineer keeps it | About 2,000 lines of ours | Its releases, plus patches against its trust model | Two systems and the seam between | Its releases, plus patches |
| Four weeks | Yes, small scope | Demo yes, rules no | Risky | Risky |

On every route we build approval ourselves. I ran B and C; D is judged from documentation only.

## I tried to break this choice

The choice depends on one claim: a gate behind OpenClaw cannot hold the rules. If it could, route C would be cheaper than A. I installed OpenClaw 2026.12.20 with the test's stub model and a small gate, and attacked it. Commands and output: **`EXPERIMENT_OPENCLAW.md`**.

- **The gate is not told who is asking**, only the tool name and arguments. Ines named Nadia in an argument and got `Payroll, June: Total for June: 41 780 EUR.`
- **The agent's own tools go around the gate by default.** With `exec`, Ines's session read a note from Elena's chat. **Here I was wrong:** one setting, `tools.allow`, removed those tools.
- **A read material stays in the chat.** OpenClaw sends it to the model again on every turn, and our gate cannot close a chat it does not own.

Two of three held. To keep the rules, our code must own the asker's identity and the chats, and then it already is the core.

## What is bad about this choice

- We build what OpenClaw has ready today: a full chat screen, messengers, schedules, image generation.
- Three days of a colleague's work are set aside, and our first demo will look plainer.
- The security bugs are ours alone, and one engineer knows the code. The core has to stay small and well tested.

**I would change my mind if** OpenClaw can pass a trusted identity to an HTTP gate (its documentation describes this, I did not test it) and can ask our code before each turn whether the chat is still open.

## Four weeks

| Week | We build | The client sees |
|---|---|---|
| 1 | The core from Part 2, Google sign-in, one real model, EU hosting | Victor approves a real material on his phone. Ines asks about salaries and gets a no |
| 2 | Chat screen, Elena's page for people and departments, encrypted chats | Elena moves Marek herself, and his Media chats close at once |
| 3 | Second vendor, cost log, "who did it" record, backups | "The Media agent wrote this draft, Ines asked" |
| 4 | All 12 people try it, fixes, documentation, handover | Start |

**Not now:** morning summaries, image and video generation, messengers, the cost page, Drive. None needs a new platform later: a summary is the agent started by a clock through the same gate, and the cost page is a report over a log the core already writes. **To settle with Elena first:** Victor wants Marek's Media chats kept open, her rule closes them. More questions are in `NOTES.md`.

## Cost

**Running: about EUR 250 a month for 12 people, range 100 to 500.** Models about EUR 180: 40 agent turns per person per working day, so about 10,500 turns a month of 6,000 tokens in and 600 out, at USD 2 and 10 per million (a mid-range list price from November 2026, to be checked). EU hosting about EUR 60. The engineer, about a day a week, is not counted.

**Leaving in a year: two to three weeks of one engineer.** The data is in an ordinary database of ours and the models sit behind a standard interface, so the work is moving the data and writing the access rule again.
