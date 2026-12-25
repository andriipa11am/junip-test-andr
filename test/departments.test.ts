import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { as, CAMPAIGN, read, resetData, say, start, stop } from './helpers.ts';

before(start);
after(stop);
beforeEach(resetData);

describe('who is in a department', () => {
  test('only the director changes it', async () => {
    for (const person of ['victor', 'ines', 'nadia']) {
      assert.equal((await as(person)('PUT', '/departments/finance/members/ines')).status, 403, person);
      assert.equal((await as(person)('DELETE', '/departments/media/members/ines')).status, 403, person);
    }
    assert.equal((await as('ines')('GET', '/materials/mat-payroll')).status, 404);
    assert.equal((await as('elena')('PUT', '/departments/nowhere/members/ines')).status, 404);
    assert.equal((await as('elena')('DELETE', '/departments/media/members/ghost')).status, 404);
  });

  test('joining opens the department at once, twice is harmless', async () => {
    assert.equal((await as('elena')('PUT', '/departments/finance/members/ines')).status, 200);
    assert.equal((await as('elena')('PUT', '/departments/finance/members/ines')).status, 200);
    assert.equal((await as('ines')('GET', '/materials/mat-payroll')).status, 200);
    assert.equal((await as('elena')('DELETE', '/departments/finance/members/ines')).status, 200);
    assert.equal((await as('elena')('DELETE', '/departments/finance/members/ines')).status, 200);
    assert.equal((await as('ines')('GET', '/materials/mat-payroll')).status, 404);
  });

  test('leaving closes materials, agents and open chats at that moment', async () => {
    const chat = (await as('ines')('POST', '/chats', { agentId: 'media-agent' })).body.id;
    assert.match((await as('ines')('POST', `/chats/${chat}/messages`, { text: read('mat-campaign') })).body.reply, new RegExp(CAMPAIGN));

    assert.equal((await as('elena')('DELETE', '/departments/media/members/ines')).status, 200);

    assert.deepEqual((await as('ines')('GET', '/materials')).body, []);
    assert.equal((await as('ines')('GET', '/materials/mat-campaign')).status, 404);
    assert.deepEqual((await as('ines')('GET', '/me/agents')).body, []);
    assert.deepEqual((await as('ines')('GET', '/chats')).body, []);
    assert.equal((await as('ines')('GET', `/chats/${chat}`)).status, 403);
    assert.equal((await as('ines')('POST', `/chats/${chat}/messages`, { text: 'What was the slogan?' })).status, 403);
    assert.equal((await as('ines')('POST', '/chats', { agentId: 'media-agent' })).status, 403);

    await as('elena')('PUT', '/departments/media/members/ines');
    assert.equal((await as('ines')('GET', `/chats/${chat}`)).status, 200);
  });

  test('Marek moves to Research: his Media chats close, also the Scribe chat that read Media', async () => {
    const media = (await as('marek')('POST', '/chats', { agentId: 'media-agent' })).body.id;
    const scribeMedia = (await as('marek')('POST', '/chats', { agentId: 'scribe' })).body.id;
    const scribeResearch = (await as('marek')('POST', '/chats', { agentId: 'scribe' })).body.id;
    await as('marek')('POST', `/chats/${scribeMedia}/messages`, { text: read('mat-campaign') });
    await as('marek')('POST', `/chats/${scribeResearch}/messages`, { text: read('mat-survey') });

    await as('elena')('DELETE', '/departments/media/members/marek');

    assert.equal((await as('marek')('GET', `/chats/${media}`)).status, 403);
    assert.equal((await as('marek')('GET', `/chats/${scribeMedia}`)).status, 403);
    assert.equal((await as('marek')('GET', `/chats/${scribeResearch}`)).status, 200);
    assert.deepEqual((await as('marek')('GET', '/chats')).body, [{ id: scribeResearch, agentId: 'scribe' }]);
    assert.doesNotMatch((await say('marek', 'scribe', read('mat-campaign'))).body.reply, new RegExp(CAMPAIGN));
  });

  test('a checker who leaves: the material goes back to the author with a reason', async () => {
    const id = (await as('ines')('POST', '/materials', { departmentId: 'media', title: 'Post', body: 'Text' })).body.id;
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'marek' });
    await as('elena')('DELETE', '/departments/media/members/marek');

    assert.equal((await as('marek')('POST', `/materials/${id}/accept`)).status, 404);
    const now = (await as('ines')('GET', `/materials/${id}`)).body;
    assert.deepEqual([now.status, now.approverId, now.reason], ['draft', null, 'The checker no longer has access.']);
    assert.equal((await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'victor' })).status, 200);
  });

  test('a checker removed from another department keeps the material', async () => {
    const id = (await as('ines')('POST', '/materials', { departmentId: 'media', title: 'Post', body: 'Text' })).body.id;
    await as('ines')('POST', `/materials/${id}/submit`, { approverId: 'marek' });
    await as('elena')('DELETE', '/departments/research/members/marek');
    assert.equal((await as('marek')('POST', `/materials/${id}/accept`)).status, 200);
  });
});
