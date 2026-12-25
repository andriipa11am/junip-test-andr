/** Chats between one person and one agent. What a person writes to an agent is theirs. */
import { canTalkTo, chatIsOpen, ownsChat } from './access.ts';
import { runTurn, type TurnRecord } from './agent/loop.ts';
import { forbidden, invalid, notFound } from './errors.ts';
import { findAgent, findChat, findPerson, nextId, store } from './store.ts';
import type { Chat, Message, Person } from './types.ts';

export function listAgents(person: Person): Array<{ id: string; name: string }> {
  return store.agents.filter((a) => canTalkTo(person, a)).map((a) => ({ id: a.id, name: a.name }));
}

export function open(person: Person, input: { agentId?: unknown }): { id: string; agentId: string } {
  if (typeof input.agentId !== 'string' || !input.agentId) throw invalid('agentId is required.');
  const agent = findAgent(input.agentId);
  if (!agent) throw notFound('No such agent.');
  if (!canTalkTo(person, agent)) throw forbidden('You may not talk to this agent.');

  const chat: Chat = { id: nextId('chat'), personId: person.id, agentId: agent.id, messages: [], departmentsTouched: [] };
  store.chats.push(chat);
  return { id: chat.id, agentId: chat.agentId };
}

export function list(person: Person): Array<{ id: string; agentId: string }> {
  return store.chats
    .filter((c) => chatIsOpen(person, c, findAgent(c.agentId)))
    .map((c) => ({ id: c.id, agentId: c.agentId }));
}

/** Somebody else's chat does not exist for me. My own chat exists, but may be closed. */
function mine(person: Person, id: string): Chat {
  const chat = findChat(id);
  if (!chat || !ownsChat(person, chat)) throw notFound('No such chat.');
  if (!chatIsOpen(person, chat, findAgent(chat.agentId))) throw forbidden('This chat is closed for you.');
  return chat;
}

export function get(person: Person, id: string): { id: string; agentId: string; messages: Message[] } {
  const chat = mine(person, id);
  return { id: chat.id, agentId: chat.agentId, messages: chat.messages.map((m) => ({ from: m.from, text: m.text })) };
}

/**
 * Nothing of a turn that did not end well is kept: not the messages, and not a draft the agent wrote in it.
 * Only what is still a draft is removed, and by the object itself, not by its id: if a person already sent
 * it for checking it is theirs now, and after a reset the same id may name another material.
 */
function forget(record: TurnRecord): void {
  store.materials = store.materials.filter((m) => !(m.status === 'draft' && record.created.includes(m)));
}

export async function send(person: Person, id: string, input: { text?: unknown }): Promise<{ reply: string }> {
  const chat = mine(person, id);
  if (typeof input.text !== 'string' || !input.text.trim()) throw invalid('text is required.');
  const agent = findAgent(chat.agentId)!; // chatIsOpen has just confirmed it exists

  const record: TurnRecord = { touched: new Set(chat.departmentsTouched), created: [] };
  let reply: string;
  try {
    reply = await runTurn(person, agent, chat.messages, input.text, record);
  } catch (error) {
    forget(record); // the model failed half way: the chat keeps nothing, so no draft stays either
    throw error;
  }

  // The model may have been thinking for a while. Look at everything again before anything leaves:
  // the person, the agent, the chat, and every department this turn touched.
  const personNow = findPerson(person.id);
  const chatNow = findChat(chat.id);
  const touchedNow = [...record.touched];
  if (!personNow || chatNow !== chat || !chatIsOpen(personNow, { ...chat, departmentsTouched: touchedNow }, findAgent(chat.agentId))) {
    forget(record);
    throw forbidden('You lost access while the agent was working. Nothing was kept.');
  }

  chat.departmentsTouched = touchedNow;
  chat.messages.push({ from: person.id, text: input.text }, { from: agent.id, text: reply });
  return { reply };
}
