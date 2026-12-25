/** Membership. The director moves people between departments; the change holds from that moment. */
import { isDirector } from './access.ts';
import { forbidden, notFound } from './errors.ts';
import { returnToAuthorIfCheckerLostAccess } from './materials.ts';
import { findDepartment, findPerson } from './store.ts';
import type { Person } from './types.ts';

function target(actor: Person, departmentId: string, personId: string): Person {
  if (!isDirector(actor)) throw forbidden('Only the director changes who is in a department.');
  if (!findDepartment(departmentId)) throw notFound('No such department.');
  const person = findPerson(personId);
  if (!person) throw notFound('No such person.');
  return person;
}

export function addMember(actor: Person, departmentId: string, personId: string): Person {
  const person = target(actor, departmentId, personId);
  if (!person.departments.includes(departmentId)) person.departments.push(departmentId);
  return person;
}

/**
 * Nothing else has to be closed by hand: materials, agents and chats are all checked against the
 * membership at the moment of each request. Only a material waiting for this person's check
 * needs a push, because nobody could decide it any more.
 */
export function removeMember(actor: Person, departmentId: string, personId: string): Person {
  const person = target(actor, departmentId, personId);
  person.departments = person.departments.filter((d) => d !== departmentId);
  returnToAuthorIfCheckerLostAccess();
  return person;
}
