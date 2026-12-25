/** The one screen of this piece: materials waiting for my check, on a phone. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canTalkTo, seesDepartment } from '../access.ts';
import { store } from '../store.ts';
import type { Person } from '../types.ts';

const SCREEN_PATH = join(import.meta.dirname, '..', 'public', 'index.html');

export function screenHtml(): string {
  return readFileSync(SCREEN_PATH, 'utf8');
}

/**
 * Names for the screen, so that it can say "the Media agent wrote this, Ines asked" instead of ids.
 * People's names are not secret inside a team of twelve. Departments and agents are limited to the
 * ones this person may see or talk to.
 */
export function directory(person: Person) {
  return {
    me: { id: person.id, name: person.name, role: person.role },
    people: store.people.map((p) => ({ id: p.id, name: p.name })),
    departments: store.departments.filter((d) => seesDepartment(person, d.id)).map((d) => ({ id: d.id, name: d.name })),
    agents: store.agents.filter((a) => canTalkTo(person, a)).map((a) => ({ id: a.id, name: a.name })),
  };
}
