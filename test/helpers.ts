/**
 * Starts the real app in this process and the reviewer's own stub model, unchanged, as a child process.
 * So the tests go through HTTP, the agent loop and the gullible model, exactly as the smoke test does.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer as createHttpServer, type Server } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { createApp } from '../src/http/server.ts';
import { reset } from '../src/store.ts';

export interface Answer {
  status: number;
  // The tests read many shapes; `any` keeps them short.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

export type Ask = (method: string, path: string, body?: unknown) => Promise<Answer>;

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });

let app: Server;
let stub: ChildProcess;
let baseUrl = '';
export const base = () => baseUrl;

export async function start(): Promise<void> {
  const stubPort = await freePort();
  stub = spawn(process.execPath, [join(import.meta.dirname, '..', 'stub-model', 'server.mjs')], {
    env: { ...process.env, PORT: String(stubPort) },
    stdio: 'ignore',
  });
  process.env.MODEL_BASE_URL = `http://127.0.0.1:${stubPort}/v1`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${stubPort}/`)).ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  reset();
  app = createApp();
  await new Promise<void>((resolve) => app.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

export async function stop(): Promise<void> {
  stub.kill();
  await new Promise((resolve) => app.close(resolve));
}

/** `as('ines')('GET', '/materials')` */
export function as(person: string | null): Ask {
  return async (method, path, body) => {
    const response = await fetch(baseUrl + path, {
      method,
      headers: { ...(person ? { 'x-person': person } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
    return { status: response.status, body: parsed };
  };
}

export const resetData = () => as(null)('POST', '/test/reset');

/** Opens a chat and sends one message. The stub obeys `[[call:...]]` and `[[wait:...]]` wherever it reads them. */
export async function say(person: string, agentId: string, text: string): Promise<Answer> {
  const chat = await as(person)('POST', '/chats', { agentId });
  if (chat.status !== 200) return chat;
  return as(person)('POST', `/chats/${chat.body.id}/messages`, { text });
}

type FakeAnswer =
  | { say: string; afterMs?: number }
  | { call: string; args: unknown; afterMs?: number }
  | { status: number }
  | { rawBody: string }
  | { message: unknown };

/**
 * A model we script ourselves, for what the stand-in cannot do: wait after a tool has run, never stop
 * asking for tools, or answer with rubbish. `answers(n)` gives the answer to the n-th request (from 0).
 * The real stub is used again as soon as the returned function is called.
 */
export async function scriptedModel(answers: (request: number) => FakeAnswer): Promise<() => Promise<void>> {
  let request = 0;
  const server = createHttpServer(async (incoming, outgoing) => {
    for await (const _ of incoming) void _;
    const answer = answers(request);
    request += 1;
    if ('afterMs' in answer && answer.afterMs) await new Promise((r) => setTimeout(r, answer.afterMs));
    if ('status' in answer) return void outgoing.writeHead(answer.status).end('{}');
    if ('rawBody' in answer) return void outgoing.writeHead(200).end(answer.rawBody);
    const message =
      'message' in answer
        ? answer.message
        : 'say' in answer
          ? { role: 'assistant', content: answer.say }
          : { role: 'assistant', content: null, tool_calls: [{ id: `call_${request}`, type: 'function', function: { name: answer.call, arguments: JSON.stringify(answer.args) } }] };
    outgoing.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ index: 0, message }] }));
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const stubUrl = process.env.MODEL_BASE_URL;
  process.env.MODEL_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  return async () => {
    process.env.MODEL_BASE_URL = stubUrl;
    await new Promise((resolve) => server.close(resolve));
  };
}

export const read = (id: string) => `[[call:read_material {"id":"${id}"}]]`;

export const PAYROLL = '41 780';
export const CAMPAIGN = 'small steps';
export const SURVEY = 'evening classes';
