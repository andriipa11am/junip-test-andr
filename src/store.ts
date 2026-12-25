import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Agent, Chat, Department, Material, Person } from './types.ts';

const SEED_PATH = join(import.meta.dirname, '..', 'fixtures', 'seed.json');

interface Seed {
  people: Person[];
  departments: Department[];
  agents: Agent[];
  materials: Array<Partial<Material> & Pick<Material, 'id' | 'departmentId' | 'title' | 'body' | 'status' | 'createdBy'>>;
}

/** Everything lives in memory. `reset()` puts it back to the seed file. */
export const store = {
  people: [] as Person[],
  departments: [] as Department[],
  agents: [] as Agent[],
  materials: [] as Material[],
  chats: [] as Chat[],
};

const counters = new Map<string, number>();

/** `mat-1`, `mat-2`, `chat-1`: each kind counts by itself. */
export function nextId(prefix: string): string {
  const next = (counters.get(prefix) ?? 0) + 1;
  counters.set(prefix, next);
  return `${prefix}-${next}`;
}

export function reset(): void {
  const seed = JSON.parse(readFileSync(SEED_PATH, 'utf8')) as Seed;
  store.people = seed.people.map((p) => ({ ...p, departments: [...p.departments] }));
  store.departments = seed.departments.map((d) => ({ ...d }));
  store.agents = seed.agents.map((a) => ({ ...a, departments: [...a.departments] }));
  store.materials = seed.materials.map((m) => ({
    id: m.id,
    departmentId: m.departmentId,
    title: m.title,
    body: m.body,
    status: m.status,
    createdBy: m.createdBy,
    viaAgent: m.viaAgent ?? null,
    approverId: m.approverId ?? null,
    reason: m.reason ?? null,
  }));
  store.chats = [];
  counters.clear();
}

export const findPerson = (id: string) => store.people.find((p) => p.id === id);
export const findDepartment = (id: string) => store.departments.find((d) => d.id === id);
export const findAgent = (id: string) => store.agents.find((a) => a.id === id);
export const findMaterial = (id: string) => store.materials.find((m) => m.id === id);
export const findChat = (id: string) => store.chats.find((c) => c.id === id);
