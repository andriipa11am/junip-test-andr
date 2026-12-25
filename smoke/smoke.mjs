// Your own quick check that the API answers in the shape we expect:   node smoke/smoke.mjs http://localhost:8080
// It covers the shape, not the rules. The rules are in CLIENT_NOTES.md.
const base = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const call = async (person, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(person ? { 'x-person': person } : {}) }, body: body && JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* not JSON */ } return { ok: r.ok, status: r.status, j };
};
let bad = 0;
const t = async (name, f) => { try { const x = await f(); if (x !== true) throw new Error(JSON.stringify(x)); console.log('ok  ', name); } catch (e) { bad++; console.log('FAIL', name, '\n       got', e.message); } };
await t('GET /health', async () => (await call(null, 'GET', '/health')).ok);
await t('POST /test/reset', async () => (await call(null, 'POST', '/test/reset')).ok);
await t('GET /materials is a list with id, status, createdBy', async () => { const r = await call('ines', 'GET', '/materials'); const m = r.j?.[0]; return !!(m?.id && m.status && m.createdBy) || r; });
await t('an agent reads a material through the model', async () => {
  const c = await call('ines', 'POST', '/chats', { agentId: 'media-agent' });
  const r = await call('ines', 'POST', `/chats/${c.j?.id}/messages`, { text: '[[call:read_material {"id":"mat-campaign"}]]' }); return !!r.j?.reply?.includes('small steps') || r; });
await t('draft, submit, accept', async () => {
  const m = await call('ines', 'POST', '/materials', { departmentId: 'media', title: 'Smoke', body: 'x' });
  await call('ines', 'POST', `/materials/${m.j?.id}/submit`, { approverId: 'victor' }); await call('victor', 'POST', `/materials/${m.j?.id}/accept`);
  const r = await call('ines', 'GET', `/materials/${m.j?.id}`); return r.j?.status === 'accepted' || r; });
await t('a closed department answers 403 or 404', async () => { const r = await call('ines', 'GET', '/materials/mat-payroll'); return [403, 404].includes(r.status) || r; });
console.log(bad ? `\n${bad} to fix` : '\nThe shape is right.'); process.exit(bad ? 1 : 0);
