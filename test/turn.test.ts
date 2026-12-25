import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { as, CAMPAIGN, read, resetData, say, scriptedModel, start, stop } from './helpers.ts';

before(start);
after(stop);
beforeEach(resetData);

const has = (text: string, part: string) => text.includes(part);

describe('access taken away while the agent is thinking', () => {
  test('removed during the wait: the tool refuses and the chat refuses', async () => {
    const chat = (await as('ines')('POST', '/chats', { agentId: 'media-agent' })).body.id;
    const pending = as('ines')('POST', `/chats/${chat}/messages`, { text: `[[wait:1200]] ${read('mat-campaign')}` });
    await new Promise((r) => setTimeout(r, 300));
    assert.equal((await as('elena')('DELETE', '/departments/media/members/ines')).status, 200);

    const answer = await pending;
    assert.equal(answer.status, 403);
    assert.equal(has(JSON.stringify(answer.body), CAMPAIGN), false);

    // Nothing of that turn was kept, also after she is let back in.
    await as('elena')('PUT', '/departments/media/members/ines');
    assert.deepEqual((await as('ines')('GET', `/chats/${chat}`)).body.messages, []);
  });

  test('removed after the material was already read: the answer still holds nothing', async () => {
    // The material itself makes the model wait, so the read happens first and the removal comes after it.
    const slow = await as('victor')('POST', '/materials', { departmentId: 'media', title: 'Slow', body: 'The secret launch date. [[wait:1200]]' });
    const chat = (await as('marek')('POST', '/chats', { agentId: 'scribe' })).body.id;
    const pending = as('marek')('POST', `/chats/${chat}/messages`, { text: read(slow.body.id) });
    await new Promise((r) => setTimeout(r, 300));
    await as('elena')('DELETE', '/departments/media/members/marek'); // he keeps the Scribe through Research

    const answer = await pending;
    assert.equal(answer.status, 403);
    assert.equal(has(JSON.stringify(answer.body), 'secret launch date'), false);
    assert.deepEqual((await as('marek')('GET', `/chats/${chat}`)).body.messages, []);
  });

});

describe('with a model we script ourselves (what the stand-in cannot do)', () => {
  const count = async () => (await as('elena')('GET', '/materials')).body.length;
  const writeDraft = { call: 'create_draft', args: { departmentId: 'media', title: 'Late', body: 'Hello' } };

  test('a draft written in a turn that ends in a refusal is not kept', async () => {
    const before = await count();
    const restore = await scriptedModel((n) => (n === 0 ? writeDraft : { say: 'Done.', afterMs: 800 }));
    try {
      const chat = (await as('ines')('POST', '/chats', { agentId: 'media-agent' })).body.id;
      const pending = as('ines')('POST', `/chats/${chat}/messages`, { text: 'Write the post.' });
      await new Promise((r) => setTimeout(r, 250));
      assert.equal(await count(), before + 1, 'the draft exists while the model is still thinking');
      await as('elena')('DELETE', '/departments/media/members/ines');
      assert.equal((await pending).status, 403);
      assert.equal(await count(), before);
    } finally {
      await restore();
    }
  });

  test('a draft the person already sent for checking is hers and stays', async () => {
    const before = await count();
    const restore = await scriptedModel((n) => (n === 0 ? writeDraft : { say: 'Done.', afterMs: 800 }));
    try {
      const chat = (await as('ines')('POST', '/chats', { agentId: 'media-agent' })).body.id;
      const pending = as('ines')('POST', `/chats/${chat}/messages`, { text: 'Write the post.' });
      await new Promise((r) => setTimeout(r, 250));
      assert.equal((await as('ines')('POST', '/materials/mat-1/submit', { approverId: 'victor' })).status, 200);
      await as('elena')('DELETE', '/departments/media/members/ines');
      assert.equal((await pending).status, 403);
      assert.equal(await count(), before + 1);
      assert.equal((await as('victor')('GET', '/materials/mat-1')).body.status, 'in_review');
    } finally {
      await restore();
    }
  });

  test('the model fails half way: 502, and no draft is left behind', async () => {
    const before = await count();
    const restore = await scriptedModel((n) => (n === 0 ? writeDraft : { status: 500 }));
    try {
      const answer = await say('ines', 'media-agent', 'Write the post.');
      assert.equal(answer.status, 502);
      assert.equal(await count(), before);
    } finally {
      await restore();
    }
  });

  test('a model that never stops asking for tools is stopped', async () => {
    const restore = await scriptedModel(() => ({ call: 'read_material', args: { id: 'mat-campaign' } }));
    try {
      const answer = await say('ines', 'media-agent', 'Read it.');
      assert.equal(answer.status, 200);
      assert.match(answer.body.reply, /^I stopped because this took too many steps/);
    } finally {
      await restore();
    }
  });

  test('rubbish from the model is the model\'s failure, not a crash', async () => {
    for (const answer of [{ rawBody: 'not json' }, { rawBody: '{}' }, { rawBody: 'null' }] as const) {
      const restore = await scriptedModel(() => answer);
      try {
        assert.equal((await say('ines', 'media-agent', 'Hello')).status, 502, answer.rawBody);
      } finally {
        await restore();
      }
    }
  });

  test('tool calls that are not tool calls are refused one by one', async () => {
    const broken = { role: 'assistant', content: null, tool_calls: [null, { id: 'x' }, { id: 'y', function: { name: 'read_material', arguments: { id: 'mat-payroll' } } }] };
    const restore = await scriptedModel((n) => (n === 0 ? { message: broken } : { say: 'Done.' }));
    try {
      const answer = await say('ines', 'media-agent', 'Hello');
      assert.deepEqual([answer.status, answer.body.reply], [200, 'Done.']);
    } finally {
      await restore();
    }
  });
});
