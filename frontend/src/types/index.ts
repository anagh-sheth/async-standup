export interface User {
  id: number;
  username: string;
  email: string;
}

export interface AgentResponse {
  id: number;
  agent_role: string;
  round_number: number;
  content: string;
  skepticism_score: number;
  created_at: string;
}

export interface Session {
  id: number;
  title: string;
  design_doc: string;
  status: string;
  judge_summary: string | null;
  created_at: string;
  updated_at: string;
  responses: AgentResponse[];
}

export interface SessionListItem {
  id: number;
  title: string;
  status: string;
  created_at: string;
}

export interface AgentPersona {
  key: string;
  name: string;
  role: string;
  avatar: string;
  color: string;
}

export interface StreamToken {
  type: "token" | "status" | "error" | "pong";
  agent_role?: string;
  round?: number;
  content: string;
}

export const AGENTS: AgentPersona[] = [
  { key: "backend_lead", name: "Marcus Chen", role: "Backend Lead", avatar: "M", color: "#3B82F6" },
  { key: "security_engineer", name: "Priya Sharma", role: "Security Engineer", avatar: "P", color: "#EF4444" },
  { key: "pm", name: "Jordan Rivera", role: "Product Manager", avatar: "J", color: "#10B981" },
  { key: "sre", name: "Alex Okafor", role: "SRE / Infrastructure", avatar: "A", color: "#F59E0B" },
  { key: "junior_dev", name: "Sam Nguyen", role: "Junior Developer", avatar: "S", color: "#8B5CF6" },
];

export const AGENT_MAP: Record<string, AgentPersona> = Object.fromEntries(
  AGENTS.map((a) => [a.key, a])
);
