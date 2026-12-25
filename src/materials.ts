/** Materials and their path: draft, in review, accepted. Only people act here; agents reach it through agent/tools.ts. */
import { canSeeMaterial, seesDepartment } from './access.ts';
import { conflict, forbidden, invalid, notFound } from './errors.ts';
import { findDepartment, findPerson, nextId, store } from './store.ts';
import type { Material, Person } from './types.ts';

export const CHECKER_LOST_ACCESS = 'The checker no longer has access.';

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

/*
 * Every action answers in the same order:
 *   404  you cannot see it (the same answer as for a material that does not exist)
 *   409  it is in the wrong state: "while it is being checked, nobody changes it"
 *   403  it is in the right state, but this is not yours to do
 *   422  the request itself makes no sense
 */

/** A material the person cannot see answers exactly like one that does not exist. */
function visible(person: Person, id: string): Material {
  const material = store.materials.find((m) => m.id === id);
  if (!material || !canSeeMaterial(person, material)) throw notFound('No such material.');
  return material;
}

export function list(person: Person): Material[] {
  return store.materials.filter((m) => canSeeMaterial(person, m));
}

export function get(person: Person, id: string): Material {
  return visible(person, id);
}

export function create(
  person: Person,
  input: { departmentId?: unknown; title?: unknown; body?: unknown },
  viaAgent: string | null = null,
): Material {
  if (!isText(input.departmentId)) throw invalid('departmentId is required.');
  if (!isText(input.title)) throw invalid('title is required.');
  if (!isText(input.body)) throw invalid('body is required.');
  if (!findDepartment(input.departmentId)) throw notFound('No such department.');
  if (!seesDepartment(person, input.departmentId)) throw forbidden('This is not your department.');

  const material: Material = {
    id: nextId('mat'),
    departmentId: input.departmentId,
    title: input.title,
    body: input.body,
    status: 'draft',
    createdBy: person.id,
    viaAgent,
    approverId: null,
    reason: null,
  };
  store.materials.push(material);
  return material;
}

export function edit(person: Person, id: string, input: { title?: unknown; body?: unknown }): Material {
  const material = visible(person, id);
  if (material.status !== 'draft') throw conflict('Only a draft can be changed.');
  if (material.createdBy !== person.id) throw forbidden('Only the author changes a draft.');
  if (input.title === undefined && input.body === undefined) throw invalid('Give a title or a body.');
  if (input.title !== undefined && !isText(input.title)) throw invalid('title must be text.');
  if (input.body !== undefined && !isText(input.body)) throw invalid('body must be text.');

  if (isText(input.title)) material.title = input.title;
  if (isText(input.body)) material.body = input.body;
  return material;
}

export function submit(person: Person, id: string, input: { approverId?: unknown }): Material {
  const material = visible(person, id);
  if (material.status !== 'draft') throw conflict('Only a draft can be sent for checking.');
  if (material.createdBy !== person.id) throw forbidden('Only the author sends a draft for checking.');
  if (!isText(input.approverId)) throw invalid('approverId is required.');

  const approver = findPerson(input.approverId);
  if (!approver) throw invalid('No such person to check it.');
  if (approver.id === material.createdBy) throw invalid('The author cannot check their own material.');
  if (!canSeeMaterial(approver, material)) throw invalid('This person is not allowed to see the material.');

  material.status = 'in_review';
  material.approverId = approver.id;
  material.reason = null;
  return material;
}

/** Only the chosen checker decides, and only while the material is in review. */
function inReviewFor(person: Person, id: string): Material {
  const material = visible(person, id);
  if (material.status !== 'in_review') throw conflict('The material is not in review.');
  if (material.approverId !== person.id) throw forbidden('You were not chosen to check this material.');
  return material;
}

export function accept(person: Person, id: string): Material {
  const material = inReviewFor(person, id);
  material.status = 'accepted';
  return material;
}

export function reject(person: Person, id: string, input: { reason?: unknown }): Material {
  const material = inReviewFor(person, id);
  if (!isText(input.reason)) throw invalid('A reason in writing is required.');
  backToDraft(material, input.reason);
  return material;
}

function backToDraft(material: Material, reason: string): void {
  material.status = 'draft';
  material.approverId = null;
  material.reason = reason;
}

/**
 * Called whenever membership changes. A material in review whose checker can no longer see it
 * cannot be decided by anyone, so it goes back to its author as a draft, with the reason.
 */
export function returnToAuthorIfCheckerLostAccess(): void {
  for (const material of store.materials) {
    if (material.status !== 'in_review' || !material.approverId) continue;
    const checker = findPerson(material.approverId);
    if (!checker || !canSeeMaterial(checker, material)) backToDraft(material, CHECKER_LOST_ACCESS);
  }
}
