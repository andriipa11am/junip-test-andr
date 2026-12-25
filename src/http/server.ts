/** The HTTP layer: the addresses of API.md, nothing else decides here. It finds out who is asking and hands over. */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import * as chats from '../chats.ts';
import * as departments from '../departments.ts';
import { HttpError, invalid, notFound, unauthorized } from '../errors.ts';
import * as materials from '../materials.ts';
import { findPerson, reset } from '../store.ts';
import type { Person } from '../types.ts';
import { directory, screenHtml } from './screen.ts';

type Body = Record<string, unknown>;
type Handler = (person: Person, params: string[], body: Body) => unknown | Promise<unknown>;

/** Every address that needs a person. The order of API.md. */
const routes: Array<[method: string, path: RegExp, handler: Handler]> = [
  ['GET', /^\/me\/agents$/, (person) => chats.listAgents(person)],
  ['POST', /^\/chats$/, (person, _, body) => chats.open(person, body)],
  ['GET', /^\/chats$/, (person) => chats.list(person)],
  ['GET', /^\/chats\/([^/]+)$/, (person, [id]) => chats.get(person, id!)],
  ['POST', /^\/chats\/([^/]+)\/messages$/, (person, [id], body) => chats.send(person, id!, body)],
  ['GET', /^\/materials$/, (person) => materials.list(person)],
  ['GET', /^\/materials\/([^/]+)$/, (person, [id]) => materials.get(person, id!)],
  ['POST', /^\/materials$/, (person, _, body) => materials.create(person, body)],
  ['PATCH', /^\/materials\/([^/]+)$/, (person, [id], body) => materials.edit(person, id!, body)],
  ['POST', /^\/materials\/([^/]+)\/submit$/, (person, [id], body) => materials.submit(person, id!, body)],
  ['POST', /^\/materials\/([^/]+)\/accept$/, (person, [id]) => materials.accept(person, id!)],
  ['POST', /^\/materials\/([^/]+)\/reject$/, (person, [id], body) => materials.reject(person, id!, body)],
  ['PUT', /^\/departments\/([^/]+)\/members\/([^/]+)$/, (person, [dep, who]) => departments.addMember(person, dep!, who!)],
  ['DELETE', /^\/departments\/([^/]+)\/members\/([^/]+)$/, (person, [dep, who]) => departments.removeMember(person, dep!, who!)],
  // Not in API.md: names for the approval screen.
  ['GET', /^\/directory$/, (person) => directory(person)],
];

const MAX_BODY_BYTES = 1_000_000;

async function readBody(request: IncomingMessage): Promise<Body> {
  request.setEncoding('utf8'); // decode as one stream, so a character split across chunks stays whole
  let raw = '';
  let bytes = 0;
  for await (const chunk of request) {
    raw += chunk;
    bytes += Buffer.byteLength(chunk as string);
    if (bytes > MAX_BODY_BYTES) throw invalid('The request is too large.');
  }
  if (!raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw invalid('The request body is not JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw invalid('The request body must be a JSON object.');
  return parsed as Body;
}

/** There is no login in this test: the header says who is asking. An unknown person gets nothing at all. */
function whoIsAsking(request: IncomingMessage): Person {
  const header = request.headers['x-person'];
  const person = typeof header === 'string' ? findPerson(header.trim()) : undefined;
  if (!person) throw unauthorized();
  return person;
}

function send(response: ServerResponse, status: number, payload: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(payload));
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const method = request.method ?? 'GET';
  // Ids here are plain words, so the path is used as it arrives: nothing to decode, nothing to normalise.
  const path = (request.url ?? '/').split('?')[0] ?? '/';

  if (method === 'GET' && path === '/health') return send(response, 200, { ok: true });
  if (method === 'POST' && path === '/test/reset') {
    reset();
    return send(response, 200, { ok: true });
  }
  if (method === 'GET' && path === '/') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end(screenHtml());
    return;
  }

  const person = whoIsAsking(request);
  for (const [routeMethod, pattern, handler] of routes) {
    const match = routeMethod === method ? pattern.exec(path) : null;
    if (!match) continue;
    const body = method === 'GET' || method === 'DELETE' ? {} : await readBody(request);
    return send(response, 200, await handler(person, match.slice(1), body));
  }
  throw notFound('No such address.');
}

export function createApp(): Server {
  return createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      if (error instanceof HttpError) return send(response, error.status, { error: error.message });
      console.error(error);
      send(response, 500, { error: 'Something went wrong on our side.' });
    });
  });
}
