/** Chats between one person and one agent. What a person writes to an agent is theirs. */
import { canTalkTo, chatIsOpen, ownsChat } from './access.ts';
import { runTurn } from './agent/loop.ts';
import type { Turn } from './agent/tools.ts';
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
function forget(turn: Turn): void {
  store.materials = store.materials.filter((m) => !(m.status === 'draft' && turn.created.includes(m)));
}

/**
 * The model may have been thinking for a while. Before anything leaves, look at everything again as it is
 * now: the person, the chat, the agent, and every department the chat has touched, this turn included.
 */
function stillOpenAfter(turn: Turn, chat: Chat): boolean {
  const person = findPerson(turn.personId);
  const sameChat = findChat(chat.id) === chat; // a reset in between replaces every chat
  return !!person && sameChat && chatIsOpen(person, { ...chat, departmentsTouched: [...turn.touched] }, findAgent(chat.agentId));
}

export async function send(person: Person, id: string, input: { text?: unknown }): Promise<{ reply: string }> {
  const chat = mine(person, id);
  if (typeof input.text !== 'string' || !input.text.trim()) throw invalid('text is required.');
  const agent = findAgent(chat.agentId)!; // `mine` has just confirmed the chat is open, so its agent exists

  const turn: Turn = { personId: person.id, agentId: agent.id, touched: new Set(chat.departmentsTouched), created: [] };
  let reply: string;
  try {
    reply = await runTurn(person, agent, chat.messages, input.text, turn);
  } catch (error) {
    forget(turn); // the model failed half way: the chat keeps nothing, so no draft stays either
    throw error;
  }

  if (!stillOpenAfter(turn, chat)) {
    forget(turn);
    throw forbidden('You lost access while the agent was working. Nothing was kept.');
  }

  chat.departmentsTouched = [...turn.touched];
  chat.messages.push({ from: person.id, text: input.text }, { from: agent.id, text: reply });
  return { reply };
}
