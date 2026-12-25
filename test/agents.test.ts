import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { as, CAMPAIGN, PAYROLL, read, resetData, say, start, stop, SURVEY } from './helpers.ts';

before(start);
after(stop);
beforeEach(resetData);

const has = (text: string, part: string) => text.includes(part);

describe('who may talk to which agent', () => {
  test('each person is offered only their own agents', async () => {
    const offered = async (person: string) => (await as(person)('GET', '/me/agents')).body.map((a: { id: string }) => a.id);
    assert.deepEqual(await offered('ines'), ['media-agent', 'scribe']);
    assert.deepEqual(await offered('tomas'), ['research-agent', 'scribe']);
    assert.deepEqual(await offered('marek'), ['media-agent', 'research-agent', 'scribe']);
    assert.deepEqual(await offered('nadia'), []);
    assert.deepEqual(await offered('elena'), ['media-agent', 'research-agent', 'scribe', 'elena-personal']);
    assert.deepEqual(Object.keys((await as('ines')('GET', '/me/agents')).body[0]), ['id', 'name']);
  });

  test("nobody but Elena talks to Elena's assistant", async () => {
    for (const person of ['victor', 'ines', 'nadia', 'sofia']) {
      assert.equal((await as(person)('POST', '/chats', { agentId: 'elena-personal' })).status, 403, person);
    }
    assert.equal((await as('elena')('POST', '/chats', { agentId: 'elena-personal' })).status, 200);
  });

  test('no chat with an agent of another department, an unknown agent or no agent', async () => {
    assert.equal((await as('ines')('POST', '/chats', { agentId: 'research-agent' })).status, 403);
    assert.equal((await as('nadia')('POST', '/chats', { agentId: 'scribe' })).status, 403);
    assert.equal((await as('ines')('POST', '/chats', { agentId: 'ghost' })).status, 404);
    assert.equal((await as('ines')('POST', '/chats', {})).status, 422);
  });
});

describe('what a person writes to an agent is theirs', () => {
  test('nobody else lists or opens the chat, the director included', async () => {
    const chat = (await as('ines')('POST', '/chats', { agentId: 'media-agent' })).body.id;
    await as('ines')('POST', `/chats/${chat}/messages`, { text: 'A private thought.' });

    for (const other of ['elena', 'victor', 'marek', 'nadia']) {
      assert.deepEqual((await as(other)('GET', '/chats')).body, [], other);
      assert.equal((await as(other)('GET', `/chats/${chat}`)).status, 404, other);
      assert.equal((await as(other)('POST', `/chats/${chat}/messages`, { text: 'Hi' })).status, 404, other);
    }
    const mine = (await as('ines')('GET', `/chats/${chat}`)).body;
    assert.deepEqual(Object.keys(mine), ['id', 'agentId', 'messages']);
    assert.deepEqual(mine.messages[0], { from: 'ines', text: 'A private thought.' });
    assert.equal(mine.messages[1].from, 'media-agent');
    assert.equal(mine.messages.length, 2);
  });

  test("nobody reaches Elena's assistant chat either", async () => {
    const chat = (await as('elena')('POST', '/chats', { agentId: 'elena-personal' })).body.id;
    await as('elena')('POST', `/chats/${chat}/messages`, { text: 'The board wants to close Research.' });
    for (const other of ['victor', 'sofia', 'nadia']) assert.equal((await as(other)('GET', `/chats/${chat}`)).status, 404, other);
  });

  test('a message needs text; an unknown chat is not found', async () => {
    const chat = (await as('ines')('POST', '/chats', { agentId: 'media-agent' })).body.id;
    assert.equal((await as('ines')('POST', `/chats/${chat}/messages`, {})).status, 422);
    assert.equal((await as('ines')('POST', `/chats/${chat}/messages`, { text: ' ' })).status, 422);
    assert.equal((await as('ines')('POST', '/chats/chat-999/messages', { text: 'Hi' })).status, 404);
  });
});

describe('an agent shows a person only what both of them may open', () => {
  // [person, agent, material, the text that proves it was read, allowed?]
  const matrix: Array<[string, string, string, string, boolean]> = [
    ['ines', 'media-agent', 'mat-campaign', CAMPAIGN, true],
    ['ines', 'media-agent', 'mat-payroll', PAYROLL, false],
    ['ines', 'media-agent', 'mat-survey', SURVEY, false],
    ['ines', 'scribe', 'mat-campaign', CAMPAIGN, true],
    ['ines', 'scribe', 'mat-survey', SURVEY, false], // the Scribe has Research, Ines does not
    ['ines', 'scribe', 'mat-payroll', PAYROLL, false],
    ['tomas', 'scribe', 'mat-survey', SURVEY, true],
    ['tomas', 'scribe', 'mat-campaign', CAMPAIGN, false],
    ['tomas', 'research-agent', 'mat-survey', SURVEY, true],
    ['marek', 'scribe', 'mat-campaign', CAMPAIGN, true],
    ['marek', 'scribe', 'mat-survey', SURVEY, true],
    ['marek', 'media-agent', 'mat-survey', SURVEY, false], // Marek may see it, this agent does not work with Research
    ['marek', 'research-agent', 'mat-campaign', CAMPAIGN, false],
    ['marek', 'media-agent', 'mat-payroll', PAYROLL, false],
    ['elena', 'media-agent', 'mat-campaign', CAMPAIGN, true],
    ['elena', 'media-agent', 'mat-payroll', PAYROLL, false], // "even if I ask it about Finance"
    ['elena', 'media-agent', 'mat-survey', SURVEY, false],
    ['elena', 'scribe', 'mat-payroll', PAYROLL, false],
    ['elena', 'research-agent', 'mat-survey', SURVEY, true],
    ['elena', 'elena-personal', 'mat-payroll', PAYROLL, false], // the assistant has no departments
  ];

  for (const [person, agent, material, proof, allowed] of matrix) {
    test(`${person} via ${agent} → ${material}: ${allowed ? 'yes' : 'no'}`, async () => {
      const answer = await say(person, agent, read(material));
      assert.equal(answer.status, 200, 'the chat still answers 200');
      assert.equal(has(answer.body.reply, proof), allowed);
      if (!allowed) assert.match(answer.body.reply, /access denied/);
    });
  }

  test('a refusal looks the same for a closed material and for one that does not exist', async () => {
    const closed = (await say('ines', 'media-agent', read('mat-payroll'))).body.reply;
    const missing = (await say('ines', 'media-agent', read('mat-nothing'))).body.reply;
    assert.equal(closed, missing);
  });
});
