export type Role = 'director' | 'head' | 'member';
export type Status = 'draft' | 'in_review' | 'accepted';

export interface Person {
  id: string;
  name: string;
  role: Role;
  departments: string[];
}

export interface Department {
  id: string;
  name: string;
}

/** A work agent serves the departments it lists. A personal agent serves its owner only. */
export interface Agent {
  id: string;
  name: string;
  kind: 'work' | 'personal';
  owner?: string;
  departments: string[];
}

export interface Material {
  id: string;
  departmentId: string;
  title: string;
  body: string;
  status: Status;
  /** The person who wrote it, or who asked an agent to write it. */
  createdBy: string;
  /** The agent that wrote it, or null when a person did. */
  viaAgent: string | null;
  approverId: string | null;
  reason: string | null;
}

export interface Message {
  /** The id of the person or of the agent. */
  from: string;
  text: string;
}

export interface Chat {
  id: string;
  personId: string;
  agentId: string;
  messages: Message[];
  /** Departments whose materials were read or written in this chat. The chat stays open only while its owner can see all of them. */
  departmentsTouched: string[];
}
