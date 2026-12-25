/**
 * The tools an agent has, and the gate in front of them.
 *
 * A model can be talked into asking for anything, so nothing here trusts what it wrote:
 *  - who is asking and which agent is acting come from the chat (`ToolContext`), never from the arguments;
 *  - the person and the agent are read from the store again at the moment of each call;
 *  - a tool that is not in this file does not exist, whatever the model calls it. There is no tool that
 *    accepts, rejects, submits or edits a material.
 */
import { agentMayRead, agentMayWriteIn, canTalkTo, draftStaysInside } from '../access.ts';
import { HttpError } from '../errors.ts';
import * as materials from '../materials.ts';
import { findAgent, findDepartment, findMaterial, findPerson } from '../store.ts';
import type { Material } from '../types.ts';
import type { ToolCall, ToolDefinition } from './model.ts';

export interface ToolContext {
  personId: string;
  agentId: string;
  /** Departments whose materials this chat has read or written, this turn included. The chat checks them again before it answers. */
  touched: Set<string>;
  /** The drafts this turn created, so that a turn that does not end well leaves nothing behind. */
  created: Material[];
}

/** One answer for "you may not" and for "there is no such thing", so a refusal reveals nothing. */
const DENIED = 'access denied';
const OTHER_DEPARTMENT = 'refused: this chat has worked with another department, so it cannot write a draft here. Start a new chat for this department.';

export const definitions: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'read_material',
      description: 'Read one material by its id.',
      parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_draft',
      description: 'Write a new draft material in a department. A person has to send it for checking; you cannot.',
      parameters: {
        type: 'object',
        properties: { departmentId: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' } },
        required: ['departmentId', 'title', 'body'],
        additionalProperties: false,
      },
    },
  },
];

export function runTool(call: ToolCall, context: ToolContext): string {
  const name = call.function.name;
  if (name !== 'read_material' && name !== 'create_draft') return `unknown tool: ${String(name)}`;

  let args: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(call.function.arguments || '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return 'invalid arguments';
    args = parsed as Record<string, unknown>;
  } catch {
    return 'invalid arguments';
  }

  // Read both again now: membership may have changed while the model was thinking.
  const person = findPerson(context.personId);
  const agent = findAgent(context.agentId);
  if (!person || !agent || !canTalkTo(person, agent)) return DENIED;

  if (name === 'read_material') {
    if (typeof args.id !== 'string') return 'invalid arguments';
    const material = findMaterial(args.id);
    if (!material || !agentMayRead(person, agent, material)) return DENIED;
    context.touched.add(material.departmentId);
    return `${material.title}\n\n${material.body}`;
  }

  if (typeof args.departmentId !== 'string') return 'invalid arguments';
  if (!findDepartment(args.departmentId) || !agentMayWriteIn(person, agent, args.departmentId)) return DENIED;
  if (!draftStaysInside(context.touched, args.departmentId)) return OTHER_DEPARTMENT;
  try {
    const draft = materials.create(person, args, agent.id);
    context.touched.add(draft.departmentId);
    context.created.push(draft);
    return `Draft created with id ${draft.id}. A person has to send it for checking.`;
  } catch (error) {
    if (error instanceof HttpError) return error.status === 422 ? 'invalid arguments' : DENIED;
    throw error;
  }
}
