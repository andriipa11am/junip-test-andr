# How I worked with the agent

I used Claude Code. The agent did not get the task in one go. Every piece of work went through the same seven stages, and each stage ends at a gate that I open.

```
spec → plan → verify the plan → implement → review → manual test → close
```

| Stage | What the agent does | The gate |
|---|---|---|
| 1. Spec | Reads the brief, the client's notes and the API. Asks me questions until nothing is unclear, then writes what is to be built and what is not. No code | I approve the spec |
| 2. Plan | Writes a file-by-file plan, with one place in the code for each access rule | I approve the plan |
| 3. Verify the plan | Checks the plan against the real files, `brief-and-decision/API.md`, the stub model and the smoke test, and corrects it | Confidence is high |
| 4. Implement | Builds phase by phase. Tests after each phase, and a commit that I confirm | Tests and smoke are green |
| 5. Review | Separate agents review the diff. One of them only attacks the access rules: it looks for a way to see what a person must not see | No critical finding is open |
| 6. Manual test | Runs every case it can with curl: allowed, refused, boundaries, isolation between people, injection inside a material, access removed while the model is thinking. Lists what only a person can check | I check the phone screen myself |
| 7. Close | Compares what was promised with what was shipped, and writes down the lessons and the places where I overruled it | |

## Rules the agent works under

They are in `CLAUDE.md`. The ones that shaped the work most:

- **One access rule, written once**, used by people's requests and by agent tools alike.
- **Who is asking comes from the request, never from the model.**
- **The reviewer's files are never changed**: `smoke/`, `stub-model/`, `fixtures/`, `brief-and-decision/API.md`. If a test fails, the code is fixed.
- **Nothing extra.** A change that was not asked for is suggested separately and waits for a yes.
- **No silent fallback.** When something does not work, the agent shows the error and stops; it does not switch to a weaker way and call it done.
- **Commits are mine to confirm**, one logical step each, never squashed.

## Phases of the implementation

1. Scaffold and config: Docker, TypeScript
2. Domain and the access rule
3. Services: materials and approval, chats, the agent loop, the tools behind the gate
4. HTTP routes and the phone screen
5. Tests of the access rules, then the smoke test

The experiment that tested the decision itself is described in `brief-and-decision/EXPERIMENT_OPENCLAW.md`.
