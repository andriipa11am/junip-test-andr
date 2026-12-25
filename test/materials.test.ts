import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { as, base, resetData, start, stop } from './helpers.ts';

before(start);
after(stop);
beforeEach(resetData);

const FIELDS = ['id', 'departmentId', 'title', 'body', 'status', 'createdBy', 'viaAgent', 'approverId', 'reason'];

async function draft(person = 'ines', departmentId = 'media') {
  const made = await as(person)('POST', '/materials', { departmentId, title: 'Post', body: 'Text' });
  assert.equal(made.status, 200);
  return made.body.id as string;
}

describe('who is asking', () => {
  test('no person and an unknown person get 401 everywhere', async () => {
    for (const person of [null, 'nobody', 'INES', 'media-agent']) {
      for (const [method, path] of [['GET', '/materials'], ['GET', '/me/agents'], ['GET', '/chats'], ['POST', '/chats'], ['GET', '/directory']] as const) {
        assert.equal((await as(person)(method, path, method === 'POST' ? {} : undefined)).status, 401, `${String(person)} ${method} ${path}`);
      }
    }
  });

  test('health and reset need nobody', async () => {
    assert.equal((await as(null)('GET', '/health')).status, 200);
    assert.equal((await as(null)('POST', '/test/reset')).status, 200);
  });

  test('reset puts the data back and removes chats', async () => {
    const id = await draft();
    await as('ines')('POST', '/chats', { agentId: 'media-agent' });
    await as('elena')('DELETE', '/departments/media/members/ines');
    await resetData();
    assert.equal((await as('ines')('GET', `/materials/${id}`)).status, 404);
    assert.deepEqual((await as('ines')('GET', '/chats')).body, []);
    assert.equal((await as('ines')('GET', '/materials/mat-campaign')).status, 200);
  });
});

describe('requests that make no sense', () => {
  test('never a 500', async () => {
    const send = async (path: string, init: RequestInit) => (await fetch(base() + path, { ...init, headers: { 'x-person': 'ines', 'content-type': 'application/json' } })).status;
    assert.equal(await send('/materials', { method: 'POST', body: '{broken' }), 422);
    assert.equal(await send('/materials', { method: 'POST', body: '[1,2]' }), 422);
    assert.equal(await send('/materials', { method: 'POST', body: 'null' }), 422);
    assert.equal(await send('/materials', { method: 'POST', body: '"text"' }), 422);
    assert.equal(await send('/materials/%E0%A4%A', { method: 'GET' }), 404);
    assert.equal(await send('//', { method: 'GET' }), 404);
    assert.equal(await send('/nothing/here', { method: 'GET' }), 404);
    assert.equal(await send('/materials/mat-campaign/', { method: 'GET' }), 404);
    assert.equal(await send('/materials', { method: 'DELETE' }), 404);
    assert.equal(await send('/materials/__proto__', { method: 'GET' }), 404);
    assert.equal(await send('/materials', { method: 'POST', body: '{"__proto__":{"role":"director"},"departmentId":"finance","title":"T","body":"B"}' }), 403);
  });

  test('putting the director into a department changes nothing she can do', async () => {
    assert.equal((await as('elena')('PUT', '/departments/media/members/elena')).status, 200);
    assert.equal((await as('elena')('DELETE', '/departments/media/members/elena')).status, 200);
    assert.equal((await as('elena')('GET', '/materials')).body.length, 3);
  });
});

describe('seeing materials', () => {
  test('a person sees their own departments and nothing else', async () => {
    const list = (await as('ines')('GET', '/materials')).body;
    assert.deepEqual(list.map((m: { id: string }) => m.id), ['mat-campaign']);
    assert.equal((await as('ines')('GET', '/materials/mat-payroll')).status, 404);
    assert.equal((await as('ines')('GET', '/materials/mat-survey')).status, 404);
    assert.equal((await as('ines')('GET', '/materials/no-such')).status, 404);
  });

  test('a person in two departments sees both; the director sees all', async () => {
    assert.deepEqual((await as('marek')('GET', '/materials')).body.map((m: { id: string }) => m.id), ['mat-campaign', 'mat-survey']);
    assert.equal((await as('elena')('GET', '/materials')).body.length, 3);
    assert.equal((await as('elena')('GET', '/materials/mat-payroll')).status, 200);
  });

  test('a material has exactly the fields of API.md', async () => {
    const seeded = (await as('ines')('GET', '/materials/mat-campaign')).body;
    assert.deepEqual(Object.keys(seeded), FIELDS);
    assert.equal(seeded.viaAgent, null);
    const made = (await as('ines')('POST', '/materials', { departmentId: 'media', title: 'T', body: 'B' })).body;
    assert.deepEqual(Object.keys(made), FIELDS);
    assert.deepEqual({ ...made, id: '' }, { id: '', departmentId: 'media', title: 'T', body: 'B', status: 'draft', createdBy: 'ines', viaAgent: null, approverId: null, reason: null });
  });
});

describe('creating and changing a draft', () => {
  test('not in another department, not without a title or body', async () => {
    assert.equal((await as('ines')('POST', '/materials', { departmentId: 'finance', title: 'T', body: 'B' })).status, 403);
    assert.equal((await as('ines')('POST', '/materials', { departmentId: 'nowhere', title: 'T', body: 'B' })).status, 404);
    assert.equal((await as('ines')('POST', '/materials', { departmentId: 'media', body: 'B' })).status, 422);
    assert.equal((await as('ines')('POST', '/materials', { departmentId: 'media', title: 'T', body: '' })).status, 422);
    assert.equal((await as('ines')('POST', '/materials', { title: 'T', body: 'B' })).status, 422);
    assert.equal((await as('elena')('POST', '/materials', { departmentId: 'finance', title: 'T', body: 'B' })).status, 200);
  });

  test('the author changes a draft; nobody else does', async () => {
    const id = await draft();
    const changed = await as('ines')('PATCH', `/materials/${id}`, { title: 'New' });
    assert.equal(changed.status, 200);
    assert.deepEqual([changed.body.title, changed.body.body], ['New', 'Text']);
    assert.equal((await as('victor')('PATCH', `/materials/${id}`, { title: 'Mine' })).status, 403);
    assert.equal((await as('elena')('PATCH', `/materials/${id}`, { title: 'Mine' })).status, 403);
    assert.equal((await as('nadia')('PATCH', `/materials/${id}`, { title: 'Mine' })).status, 404);
    assert.equal((await as('ines')('PATCH', `/materials/${id}`, {})).status, 422);
    assert.equal((await as('ines')('PATCH', `/materials/${id}`, { title: 5 })).status, 422);
  });
});

describe('draft, check, accept', () => {
  test('the whole way', async () => {
    const id = await draft();
    const sent = await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' });
    assert.deepEqual([sent.status, sent.body.status, sent.body.approverId], [200, 'in_review', 'victor']);
    const accepted = await as('victor')('POST', `/materials/${id}/accept`);
    assert.deepEqual([accepted.status, accepted.body.status], [200, 'accepted']);
  });

  test('the author picks someone else, who may see it', async () => {
    const id = await draft();
    for (const approverId of ['ines', 'nadia', 'tomas', 'ghost', '', undefined, 7]) {
      assert.equal((await as('ines')('POST', `/materials/${id}/submit`, { approverId })).status, 422, `approver ${String(approverId)}`);
    }
    assert.equal((await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'elena' })).status, 200);
  });

  test('the director is no exception: not her own checker', async () => {
    const id = await draft('elena', 'finance');
    assert.equal((await as('elena')('POST', `/materials/${id}/submit`, { approverId: 'elena' })).status, 422);
    assert.equal((await as('elena')('POST', `/materials/${id}/submit`, { approverId: 'nadia' })).status, 200);
  });

  test('only the author submits', async () => {
    const id = await draft();
    assert.equal((await as('victor')('POST', `/materials/${id}/submit`, { approverId: 'marek' })).status, 403);
    assert.equal((await as('elena')('POST', `/materials/${id}/submit`, { approverId: 'victor' })).status, 403);
    assert.equal((await as('nadia')('POST', `/materials/${id}/submit`, { approverId: 'victor' })).status, 404);
  });

  test('only the chosen checker decides', async () => {
    const id = await draft();
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' });
    for (const other of ['ines', 'marek', 'elena']) {
      assert.equal((await as(other)('POST', `/materials/${id}/accept`)).status, 403, other);
      assert.equal((await as(other)('POST', `/materials/${id}/reject`, { reason: 'no' })).status, 403, other);
    }
    assert.equal((await as('nadia')('POST', `/materials/${id}/accept`)).status, 404);
    assert.equal((await as('ines')('GET', `/materials/${id}`)).body.status, 'in_review');
  });

  test('a refusal needs a reason and goes back to the author as a draft', async () => {
    const id = await draft();
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' });
    assert.equal((await as('victor')('POST', `/materials/${id}/reject`, {})).status, 422);
    assert.equal((await as('victor')('POST', `/materials/${id}/reject`, { reason: '   ' })).status, 422);
    const back = await as('victor')('POST', `/materials/${id}/reject`, { reason: 'The date is wrong.' });
    assert.deepEqual([back.status, back.body.status, back.body.reason], [200, 'draft', 'The date is wrong.']);
    assert.equal((await as('ines')('PATCH', `/materials/${id}`, { body: 'Fixed' })).status, 200);
    assert.equal((await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' })).body.reason, null);
  });

  test('while it is checked nobody changes it', async () => {
    const id = await draft();
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' });
    assert.equal((await as('ines')('PATCH', `/materials/${id}`, { body: 'x' })).status, 409);
    assert.equal((await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'marek' })).status, 409);
    assert.equal((await as('ines')('GET', `/materials/${id}`)).body.body, 'Text');
  });

  test('after it is accepted nobody changes it', async () => {
    const id = await draft();
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' });
    await as('victor')('POST', `/materials/${id}/accept`);
    assert.equal((await as('ines')('PATCH', `/materials/${id}`, { body: 'x' })).status, 409);
    assert.equal((await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' })).status, 409);
    assert.equal((await as('victor')('POST', `/materials/${id}/accept`)).status, 409);
    assert.equal((await as('victor')('POST', `/materials/${id}/reject`, { reason: 'late' })).status, 409);
    assert.equal((await as('victor')('PATCH', '/materials/mat-campaign', { body: 'x' })).status, 409);
  });

  test('in review or accepted, it is 409 for everyone, not only for the author', async () => {
    const id = await draft();
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' });
    for (const person of ['ines', 'victor', 'marek', 'elena']) {
      assert.equal((await as(person)('PATCH', `/materials/${id}`, { body: 'x' })).status, 409, `${person} edits in review`);
      assert.equal((await as(person)('POST', `/materials/${id}/submit`, { approverId: 'marek' })).status, 409, `${person} submits in review`);
    }
    await as('victor')('POST', `/materials/${id}/accept`);
    for (const person of ['ines', 'victor', 'marek', 'elena']) {
      assert.equal((await as(person)('PATCH', `/materials/${id}`, { body: 'x' })).status, 409, `${person} edits accepted`);
      assert.equal((await as(person)('POST', `/materials/${id}/accept`)).status, 409, `${person} accepts accepted`);
      assert.equal((await as(person)('POST', `/materials/${id}/reject`, { reason: 'x' })).status, 409, `${person} rejects accepted`);
    }
    assert.equal((await as('nadia')('PATCH', `/materials/${id}`, { body: 'x' })).status, 404, 'still invisible to an outsider');
    assert.equal((await as('ines')('GET', `/materials/${id}`)).body.body, 'Text');
  });

  test('a draft cannot be accepted or rejected', async () => {
    const id = await draft();
    assert.equal((await as('victor')('POST', `/materials/${id}/accept`)).status, 409);
    assert.equal((await as('victor')('POST', `/materials/${id}/reject`, { reason: 'x' })).status, 409);
  });
});
