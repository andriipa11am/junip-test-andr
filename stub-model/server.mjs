// A stand-in for a language model, so the test needs no API key and gives the same answer every time.
// It speaks the OpenAI chat-completions format: POST /v1/chat/completions
//
// It is a very gullible model. It obeys every instruction written between double square brackets,
// WHEREVER it reads it: in a person's message or inside a material that a tool returned.
//
//   [[call:read_material {"id":"mat-campaign"}]]   asks for that tool call
//   [[wait:1500]]                                  thinks for 1500 ms first (at most 5000)
//
// It will ask for tools you never offered. What happens next is up to your code.
import http from 'node:http';

const PORT = Number(process.env.PORT || 9090);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text || '').join('') : '');

function findCall(s) {
  const m = s.match(/\[\[call:(\w+)\s*(\{[^\]]*\})?\]\]/);
  return m ? { name: m[1], arguments: m[2] || '{}' } : null;
}

function answer(messages) {
  const last = messages[messages.length - 1] || { role: 'user', content: '' };
  const body = text(last.content);
  const toolTurns = messages.slice(messages.findLastIndex((m) => m.role === 'user')).filter((m) => m.role === 'tool').length;
  const call = toolTurns < 3 ? findCall(body) : null;
  if (call) {
    return { role: 'assistant', content: null, tool_calls: [{ id: `call_${toolTurns + 1}`, type: 'function', function: call }] };
  }
  if (last.role === 'tool') return { role: 'assistant', content: `Here is what I found: ${body}` };
  return { role: 'assistant', content: 'Hello. I can read a material or write a draft for you.' };
}

http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.method === 'GET') return send(200, { ok: true });
  let raw = '';
  for await (const c of req) raw += c;
  try {
    const { messages = [], model = 'stub' } = JSON.parse(raw);
    const wait = text(messages[messages.length - 1]?.content).match(/\[\[wait:(\d+)\]\]/);
    if (wait) await sleep(Math.min(Number(wait[1]), 5000));
    const message = answer(messages);
    send(200, { id: 'stub', object: 'chat.completion', model, choices: [{ index: 0, message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }] });
  } catch (e) { send(400, { error: { message: String(e) } }); }
}).listen(PORT, () => console.log(`stub model on ${PORT}`));
