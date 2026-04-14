const BASE = "/api";

function getToken(): string | null {
  return localStorage.getItem("token");
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  register: (username: string, email: string, password: string) =>
    request<{ access_token: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ access_token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ id: number; username: string; email: string }>("/auth/me"),

  createSession: (title: string, design_doc: string) =>
    request<any>("/sessions/", {
      method: "POST",
      body: JSON.stringify({ title, design_doc }),
    }),

  listSessions: () => request<any[]>("/sessions/"),

  getSession: (id: number) => request<any>(`/sessions/${id}`),

  updateSession: (id: number, data: { title?: string; design_doc?: string }) =>
    request<any>(`/sessions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteSession: (id: number) =>
    request<void>(`/sessions/${id}`, { method: "DELETE" }),
};
