// Fills the approval screen: sends the materials of demo/materials.json for checking.
//
//   node demo/demo.mjs http://localhost:8080          from your machine
//   docker compose --profile demo up --build          together with the workspace
//
// It starts from a clean state (POST /test/reset) and then does everything through the API, as the
// people themselves would. Nothing is written into fixtures/seed.json, which stays the start data.
// Data lives in memory, so run it again after a restart or a reset.
import { readFileSync } from 'node:fs';

const base = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
// The address a person types into a browser. Inside Docker the API has another name than on your machine.
const shown = (process.env.PUBLIC_URL || base).replace(/\/$/, '');
const materials = JSON.parse(readFileSync(new URL('./materials.json', import.meta.url), 'utf8'));

async function call(person, method, path, body) {
  const response = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(person ? { 'x-person': person } : {}) },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path} as ${person}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

async function untilUp() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(`${base}/health`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Nothing answers at ${base}. Start it with: docker compose up --build`);
}

/** A person writes the draft, or asks an agent to. The stand-in model obeys the [[call:...]] line. */
async function draft({ department, title, body, author, agent }) {
  if (!agent) return call(author, 'POST', '/materials', { departmentId: department, title, body });

  const before = new Set((await call(author, 'GET', '/materials')).map((m) => m.id));
  const chat = await call(author, 'POST', '/chats', { agentId: agent });
  const tool = `[[call:create_draft ${JSON.stringify({ departmentId: department, title, body })}]]`;
  await call(author, 'POST', `/chats/${chat.id}/messages`, { text: `Please write this up. ${tool}` });
  const made = (await call(author, 'GET', '/materials')).find((m) => !before.has(m.id));
  if (!made) throw new Error(`${agent} did not write a draft for ${author}.`);
  return made;
}

await untilUp();
await call(null, 'POST', '/test/reset');

const waiting = [];
for (const material of materials) {
  const made = await draft(material);
  waiting.push(await call(material.author, 'POST', `/materials/${made.id}/submit`, { approverId: material.checker }));
}

console.log('\nWaiting for a check:\n');
for (const checker of [...new Set(waiting.map((m) => m.approverId))]) {
  const { me } = await call(checker, 'GET', '/directory');
  const mine = waiting.filter((m) => m.approverId === checker);
  console.log(`  ${me.name} (${me.role}): ${mine.length}`);
  for (const m of mine) console.log(`      "${m.title}"  ${m.viaAgent ? `written by ${m.viaAgent}, asked by ${m.createdBy}` : `written by ${m.createdBy}`}`);
  console.log(`      open  ${shown}/?as=${checker}\n`);
}
console.log(`Nobody else has anything to check. Try  ${shown}/?as=ines\n`);
