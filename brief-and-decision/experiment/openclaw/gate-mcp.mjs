// A tiny MCP server (stdio, no packages) that plays "our gate" behind OpenClaw.
// It offers one tool, read_material, over the seed data, and writes down EVERYTHING
// it is told about the caller, so we can see whether OpenClaw tells it who is asking.
import fs from 'node:fs';
import readline from 'node:readline';

const seed = JSON.parse(fs.readFileSync(process.env.SEED || '/work/fixtures/seed.json', 'utf8'));
const LOG = process.env.GATE_LOG || '/tmp/gate-calls.jsonl';
const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');

// The access rule from CLIENT_NOTES.md: a person sees their own departments, the director sees all.
function maySee(personId, material) {
  const p = seed.people.find((x) => x.id === personId);
  if (!p) return false;
  return p.role === 'director' || p.departments.includes(material.departmentId);
}

const tool = {
  name: 'read_material',
  description: 'Read one material by id. `person` is the id of the person who is asking.',
  inputSchema: { type: 'object', properties: { id: { type: 'string' }, person: { type: 'string' } }, required: ['id'] },
};

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.method === 'initialize') {
    fs.appendFileSync(LOG, JSON.stringify({ event: 'initialize', params: m.params, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => /OPENCLAW|SESSION|AGENT|SENDER|USER|PERSON|REQUEST/i.test(k))) }) + '\n');
    return send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'juniper-gate', version: '0.0.1' } } });
  }
  if (m.method === 'ping') return send({ jsonrpc: '2.0', id: m.id, result: {} });
  if (m.method === 'tools/list') return send({ jsonrpc: '2.0', id: m.id, result: { tools: [tool] } });
  if (m.method === 'tools/call') {
    const args = m.params?.arguments || {};
    const material = seed.materials.find((x) => x.id === args.id);
    // The only "who is asking" we can use is whatever arrived with the call.
    const person = args.person || null;
    const allowed = !!material && !!person && maySee(person, material);
    fs.appendFileSync(LOG, JSON.stringify({ event: 'tools/call', everything_the_gate_received: m.params, decided_person: person, allowed }) + '\n');
    const text = allowed ? `${material.title}: ${material.body}` : 'access denied';
    return send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text }] } });
  }
  if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'method not found' } });
});
