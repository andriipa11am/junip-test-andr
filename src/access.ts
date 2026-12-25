/**
 * Every access rule of the workspace is in this file, and nowhere else.
 *
 * People's requests and agents' tools both come here. The functions are pure: they look at the
 * person, the agent and the material they are given, so the caller decides the moment of the check.
 * Callers pass objects read from the store at that moment, never ids remembered from earlier and
 * never anything a model wrote.
 */
import type { Agent, Chat, Material, Person } from './types.ts';

export function isDirector(person: Person): boolean {
  return person.role === 'director';
}

/** A person sees their own departments. The director sees every department. */
export function seesDepartment(person: Person, departmentId: string): boolean {
  return isDirector(person) || person.departments.includes(departmentId);
}

export function canSeeMaterial(person: Person, material: Material): boolean {
  return seesDepartment(person, material.departmentId);
}

/** Agents and departments are many to many: an agent works with exactly the departments it lists. */
export function agentWorksWith(agent: Agent, departmentId: string): boolean {
  return agent.departments.includes(departmentId);
}

/**
 * The rule for everything an agent does on a person's behalf, decided per department:
 * the person may see that department AND the agent works with it.
 * A department only one of the two has gives nothing. This holds for the director too.
 */
function agentMayActIn(person: Person, agent: Agent, departmentId: string): boolean {
  return seesDepartment(person, departmentId) && agentWorksWith(agent, departmentId);
}

export function agentMayRead(person: Person, agent: Agent, material: Material): boolean {
  return agentMayActIn(person, agent, material.departmentId);
}

export function agentMayWriteIn(person: Person, agent: Agent, departmentId: string): boolean {
  return agentMayActIn(person, agent, departmentId);
}

/**
 * An agent that serves two departments must not carry one into the other. A draft is seen by its whole
 * department, so a draft in Media written in a chat that has read Research would show Research to people
 * who cannot open it. So a chat writes a draft only into a department if it has touched no other one.
 * This also stops an instruction planted in a material from making the agent copy across.
 */
export function draftStaysInside(departmentsTouched: Iterable<string>, departmentId: string): boolean {
  for (const touched of departmentsTouched) if (touched !== departmentId) return false;
  return true;
}

/**
 * Who may talk to which agent.
 * A personal assistant answers its owner only. A work agent answers the director and
 * anyone who shares at least one department with it.
 */
export function canTalkTo(person: Person, agent: Agent): boolean {
  if (agent.kind === 'personal') return agent.owner === person.id;
  return isDirector(person) || agent.departments.some((d) => person.departments.includes(d));
}

/** What a person writes to an agent is theirs. Nobody else has that chat, the director included. */
export function ownsChat(person: Person, chat: Chat): boolean {
  return chat.personId === person.id;
}

/**
 * A chat is open only for the person who started it, only while they may still talk to its agent,
 * and only while they can still see every department whose materials were read or written in it.
 * Nobody else opens it, the director included.
 */
export function chatIsOpen(person: Person, chat: Chat, agent: Agent | undefined): boolean {
  if (!ownsChat(person, chat)) return false;
  if (!agent || !canTalkTo(person, agent)) return false;
  return chat.departmentsTouched.every((d) => seesDepartment(person, d));
}
