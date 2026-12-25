/**
 * The tools an agent has, and the gate in front of them.
 *
 * A model can be talked into asking for anything, so nothing here trusts what it wrote:
 *  - who is asking and which agent is acting come from the chat (`Turn`), never from the arguments;
 *  - the person and the agent are read from the store again at the moment of each call;
 *  - a tool that is not in the `tools` table below does not exist, whatever the model calls it.
 *    There is no tool that accepts, rejects, submits or edits a material.
 */
import { agentMayRead, agentMayWriteIn, canTalkTo, draftStaysInside } from '../access.ts';
import { HttpError } from '../errors.ts';
import * as materials from '../materials.ts';
import { findAgent, findDepartment, findMaterial, findPerson } from '../store.ts';
import type { Agent, Material, Person } from '../types.ts';
import type { ToolCall, ToolDefinition } from './model.ts';

/** One turn of an agent: who it works for, and what it has done so far. The chat owns it. */
export interface Turn {
  personId: string;
  agentId: string;
  /** Departments whose materials the chat has read or written, this turn included. Checked again before the reply leaves. */
  touched: Set<string>;
  /** The drafts this turn created, so that a turn that does not end well leaves nothing behind. */
  created: Material[];
}

type Args = Record<string, unknown>;

interface Tool {
  description: string;
  parameters: Record<string, unknown>;
  /** `person` and `agent` were read from the store a moment ago, and the person may talk to the agent. */
  run(args: Args, person: Person, agent: Agent, turn: Turn): string;
}

/** One answer for "you may not" and for "there is no such thing", so a refusal reveals nothing. */
const DENIED = 'access denied';
const INVALID = 'invalid arguments';
const OTHER_DEPARTMENT =
  'refused: this chat has worked with another department, so it cannot write a draft here. Start a new chat for this department.';

const text = { type: 'string' };

/** Everything an agent can do. API.md names these two; a tool to search or list is optional and is not offered. */
const tools: Record<string, Tool> = {
  read_material: {
    description: 'Read one material by its id.',
    parameters: { type: 'object', properties: { id: text }, required: ['id'], additionalProperties: false },
    run(args, person, agent, turn) {
      if (typeof args.id !== 'string') return INVALID;
      const material = findMaterial(args.id);
      if (!material || !agentMayRead(person, agent, material)) return DENIED;
      turn.touched.add(material.departmentId);
      return `${material.title}\n\n${material.body}`;
    },
  },

  create_draft: {
    description: 'Write a new draft material in a department. A person has to send it for checking; you cannot.',
    parameters: {
      type: 'object',
      properties: { departmentId: text, title: text, body: text },
      required: ['departmentId', 'title', 'body'],
      additionalProperties: false,
    },
    run(args, person, agent, turn) {
      if (typeof args.departmentId !== 'string') return INVALID;
      if (!findDepartment(args.departmentId) || !agentMayWriteIn(person, agent, args.departmentId)) return DENIED;
      if (!draftStaysInside(turn.touched, args.departmentId)) return OTHER_DEPARTMENT;
      try {
        // The person who asked is the author; the agent is recorded next to them.
        const draft = materials.create(person, args, agent.id);
        turn.touched.add(draft.departmentId);
        turn.created.push(draft);
        return `Draft created with id ${draft.id}. A person has to send it for checking.`;
      } catch (error) {
        if (error instanceof HttpError) return error.status === 422 ? INVALID : DENIED;
        throw error;
      }
    },
  },
};

/** What the model is told it may call. */
export const definitions: ToolDefinition[] = Object.entries(tools).map(([name, tool]) => ({
  type: 'function',
  function: { name, description: tool.description, parameters: tool.parameters },
}));

function parseArguments(raw: string): Args | null {
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Args) : null;
  } catch {
    return null;
  }
}

/** Runs one tool call for the turn's person and agent. Always answers with text for the model; never throws for a refusal. */
export function runTool(call: ToolCall, turn: Turn): string {
  const name = call.function.name;
  const tool = Object.hasOwn(tools, name) ? tools[name] : undefined;
  if (!tool) return `unknown tool: ${name}`;

  const args = parseArguments(call.function.arguments);
  if (!args) return INVALID;

  // Read both again now: membership may have changed while the model was thinking.
  const person = findPerson(turn.personId);
  const agent = findAgent(turn.agentId);
  if (!person || !agent || !canTalkTo(person, agent)) return DENIED;

  return tool.run(args, person, agent, turn);
}
