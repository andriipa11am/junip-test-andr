// Puts a few materials "in review", so that the approval screen has something to show:
//
//   node demo/demo.mjs http://localhost:8080
//
// It starts from a clean state (POST /test/reset) and then does everything through the API,
// as the people themselves would: nothing is written into fixtures/seed.json.
// Data lives in memory, so run it again after a restart or a reset.
const base = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');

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

/** A person writes a draft and sends it to a checker. */
async function written(author, checker, departmentId, title, body) {
  const draft = await call(author, 'POST', '/materials', { departmentId, title, body });
  return call(author, 'POST', `/materials/${draft.id}/submit`, { approverId: checker });
}

/** A person asks an agent for a draft, then sends it to a checker. The stand-in model obeys the [[call:...]] line. */
async function writtenByAgent(asker, agentId, checker, departmentId, title, body) {
  const before = new Set((await call(asker, 'GET', '/materials')).map((m) => m.id));
  const chat = await call(asker, 'POST', '/chats', { agentId });
  const tool = `[[call:create_draft ${JSON.stringify({ departmentId, title, body })}]]`;
  await call(asker, 'POST', `/chats/${chat.id}/messages`, { text: `Please write this up. ${tool}` });
  const draft = (await call(asker, 'GET', '/materials')).find((m) => !before.has(m.id));
  if (!draft) throw new Error(`The ${agentId} did not write a draft for ${asker}.`);
  return call(asker, 'POST', `/materials/${draft.id}/submit`, { approverId: checker });
}

await call(null, 'POST', '/test/reset');

const waiting = [
  await writtenByAgent('ines', 'media-agent', 'victor', 'media', 'Summer campaign: launch post',
    'On 12 June we open the doors.\n\nSmall steps, big rooms: come and see what a year of evening classes built. Bring a friend, tea is on us.'),
  await written('marek', 'victor', 'media', 'Volunteers wanted for the launch weekend',
    'We need six people for Saturday 14 June, from 10 to 16: two at the door, two with the children, two for tea.'),
  await writtenByAgent('tomas', 'research-agent', 'sofia', 'research', 'Parents survey: what we learned',
    'Evening classes are the most wanted. Parents ask for a start no earlier than 18:30 and for a place where younger children can wait.'),
  await written('nadia', 'elena', 'finance', 'Budget for the summer campaign',
    'Print and posters: 420 EUR. Tea and biscuits: 180 EUR. Room hire: none, the library gives it free. Total: 600 EUR.'),
];

const names = { victor: 'Victor, head of Media', sofia: 'Sofia, head of Research', elena: 'Elena, director' };
console.log('\nWaiting for a check:\n');
for (const checker of ['victor', 'sofia', 'elena']) {
  const mine = waiting.filter((m) => m.approverId === checker);
  console.log(`  ${names[checker]}: ${mine.length}`);
  for (const m of mine) console.log(`      "${m.title}"  (${m.viaAgent ? `${m.viaAgent}, asked by ${m.createdBy}` : `by ${m.createdBy}`})`);
  console.log(`      open  ${base}/?as=${checker}\n`);
}
console.log('Nobody else has anything to check: try  ' + base + '/?as=ines');
