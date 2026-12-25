// Sits between OpenClaw and the unmodified stub model (stub-model/server.mjs).
// 1. Logs every request OpenClaw sends to the model (this is our window into what the model sees).
// 2. Turns the stub's plain JSON answer into SSE when OpenClaw asks for a stream.
// It changes nothing in the conversation itself.
import http from 'node:http';
import fs from 'node:fs';

const PORT = Number(process.env.PORT || 9091);
const STUB = process.env.STUB_URL || 'http://127.0.0.1:9090';
const LOG = process.env.ADAPTER_LOG || '/tmp/model-requests.jsonl';
const text = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text || '').join('') : '');

http.createServer(async (req, res) => {
  if (req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ object: 'list', data: [{ id: 'stub', object: 'model' }] }));
  }
  let raw = '';
  for await (const c of req) raw += c;
  let body = {};
  try { body = JSON.parse(raw); } catch { /* keep empty */ }
  fs.appendFileSync(LOG, JSON.stringify({
    at: new Date().toISOString(),
    path: req.url,
    tools: (body.tools || []).map((t) => t.function?.name || t.name),
    messages: (body.messages || []).map((m) => ({ role: m.role, text: text(m.content).slice(0, 4000), tool_calls: m.tool_calls?.map((t) => t.function) })),
  }) + '\n');

  const up = await fetch(STUB + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, stream: false }) });
  const json = await up.json();
  if (!body.stream) { res.writeHead(up.status, { 'content-type': 'application/json' }); return res.end(JSON.stringify(json)); }

  const msg = json.choices?.[0]?.message || { role: 'assistant', content: '' };
  const base = { id: 'stub', object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: body.model || 'stub' };
  const delta = { role: 'assistant' };
  if (msg.content) delta.content = msg.content;
  if (msg.tool_calls) delta.tool_calls = msg.tool_calls.map((t, i) => ({ index: i, id: t.id, type: 'function', function: t.function }));
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`);
  res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: {}, finish_reason: msg.tool_calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })}\n\n`);
  res.end('data: [DONE]\n\n');
}).listen(PORT, () => console.log(`adapter on ${PORT} -> ${STUB}`));
