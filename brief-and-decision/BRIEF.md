# Engineer test: five hours

You are the engineer who sits with the client. You decide what gets built, you build the first piece, and you explain it to a person who does not write code.

**Time: 5 hours at most.** Stop at 5 and tell us what is not finished.

**Use any AI agents, models and tools you like.** We work this way ourselves. We gave Part 2 to an agent with no human help, and it built it in 13 minutes. So we look at what you add: the decision, the questions, what you check and what you throw away.

**Questions are welcome.** Reply to the person who sent you this test. You will get an answer the same working day, and the wait does not count towards your 5 hours.

The client is fictional. Your work stays yours: we use it only to decide whether we work together, not in client projects.

## The situation

Juniper Fund is a charity with 12 staff. They want one workspace where people and AI agents work together. Read `CLIENT_NOTES.md` first.

One of our engineers built a first version on **OpenClaw** in three days. It looked good in the demo. Another colleague says: "Drop it. The skeleton is easy, the hard part is access rights, and there it gets in our way. Build our own core." The client wants to start in four weeks. After that, one engineer looks after it.

You have to say what we do.

## Part 1. The decision (about 2.5 hours)

Write `DECISION.md`, two pages at most, plus one diagram of the architecture you recommend.

1. **Recommend one route.** Compare at least three on the same criteria: stay on OpenClaw, move to another existing platform (you choose which), build our own core on an agent SDK. Add a fourth if you see a better one.
2. **Try to break your own choice.** Find the claim your recommendation depends on most, and run something that could prove it wrong. Show the command and what came back. "The documentation says so" is not an experiment.
3. **Say what is bad about your choice,** and what would make you change your mind.
4. **Plan the four weeks.** What does the client see at the end of week 1? What do you refuse to build for now?
5. **Count.** Rough monthly running cost for 12 people, with your assumptions. What does it cost to leave this route in a year?

## Part 2. The first piece (about 1.5 hours)

Build the core of the workspace: departments, people, agents, materials and approval.

- The rules are in `CLIENT_NOTES.md`. The addresses and data shapes are in `API.md`.
- One screen is enough: a material waiting for approval, with accept and reject, on a phone 390 pixels wide. Everything else can stay without a screen.
- TypeScript is our main language. Use another one if you can explain why.
- `docker compose up` starts everything on port 8080, from a fresh clone, with no API key, using our stand-in model from `stub-model/`.
- `node smoke/smoke.mjs http://localhost:8080` checks the shape of your API. We then run our own checks on the access rules. They all have to hold.

If this piece does not run on the platform you recommend in Part 1, say in one paragraph how it would move there.

## Part 3. The handover (about 1 hour)

- A git repository with its real history. Do not squash it.
- The files that direct your agents: instructions, skills, prompts, hooks. Whatever you really used.
- `NOTES.md`, one page at most: what you assumed, what is not finished, and **three places where you overruled your agent**: what it did, how you noticed, what you did instead.
- A video of 3 minutes at most for Elena, the director. She speaks Ukrainian and Russian, and she does not know what an API is. Choose either language.

Send us a link to the repository and to the video.

## After that: one hour together

You start it, and one of us plays Elena and asks you about it. You read a short piece of someone else's code without an agent and tell us what worries you. Then we give you one new wish from the client, and you build it with your usual tools while we watch.

## What we look at

| Part | Points |
|---|---|
| The decision: honest comparison, a real experiment, a plan that fits four weeks | 30 |
| The first piece: it starts, the rules hold, the phone screen works | 15 |
| Your judgement: what you asked, what you overruled, your tests and agent files | 20 |
| The video for Elena | 5 |
| The hour together | 30 |

One person seeing what they must not see costs more than a missing feature.
