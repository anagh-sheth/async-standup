import { useState } from "react";
import { api } from "../utils/api";

interface Props {
  onCreated: (sessionId: number) => void;
  onBack: () => void;
}

const EXAMPLE = `# Feature: JWT Authentication Redesign

## Problem Statement
Our current session-based auth doesn't scale horizontally — sessions are stored in-memory and don't survive pod restarts. Mobile clients also can't use cookies effectively.

## Proposed Solution
Replace session cookies with JWT access tokens + refresh token rotation.

- Access token: 15 min TTL, stored in memory on the client
- Refresh token: 30 day TTL, stored in httpOnly cookie, rotated on every use

## Data Model Changes

### New table: \`refresh_tokens\`
| Column | Type | Notes |
|--------|------|-------|
| id | UUID | primary key |
| user_id | FK | references users.id |
| token_hash | VARCHAR | SHA-256 of token |
| expires_at | TIMESTAMP | 30 days from issue |
| revoked | BOOLEAN | default false |

## API Changes
- \`POST /auth/login\` → returns \`{ access_token, expires_in }\`
- \`POST /auth/refresh\` → rotates refresh token, returns new access token
- \`POST /auth/logout\` → revokes refresh token

## Migration Plan
1. Phase 1 (Week 1): Deploy new endpoints alongside existing session auth
2. Phase 2 (Week 2): Migrate web client to JWT
3. Phase 3 (Week 3): Migrate mobile clients
4. Phase 4 (Week 4): Remove session auth, clean up`;

export default function NewSession({ onCreated, onBack }: Props) {
  const [title, setTitle] = useState("");
  const [designDoc, setDesignDoc] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !designDoc.trim()) return;
    setLoading(true);
    setError("");
    try {
      const session = await api.createSession(title, designDoc);
      onCreated(session.id);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      {/* Back */}
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-white/40 hover:text-white/70 mb-8 text-sm transition-colors group"
      >
        <svg className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Back
      </button>

      <div className="mb-8">
        <h2 className="text-2xl font-bold text-white mb-1">New Design Review</h2>
        <p className="text-white/40 text-sm">Paste your design doc and five AI engineers will debate it in real time.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Title */}
        <div>
          <label className="block text-xs font-medium text-white/50 mb-1.5 uppercase tracking-wider">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. JWT Authentication Redesign"
            className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/20 text-sm focus:outline-none focus:border-violet-500/60 focus:bg-white/[0.07] transition-all"
            required
          />
        </div>

        {/* Design doc */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Design Document</label>
            <button
              type="button"
              onClick={() => setDesignDoc(EXAMPLE)}
              className="text-xs text-violet-400 hover:text-violet-300 transition-colors font-medium"
            >
              Load example →
            </button>
          </div>
          <textarea
            value={designDoc}
            onChange={(e) => setDesignDoc(e.target.value)}
            placeholder="# Your Feature Design&#10;&#10;## Problem Statement&#10;...&#10;&#10;## Proposed Solution&#10;..."
            rows={20}
            className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/20 text-sm focus:outline-none focus:border-violet-500/60 focus:bg-white/[0.07] transition-all font-mono resize-y leading-relaxed"
            required
          />
          <p className="text-xs text-white/20 mt-1.5">Markdown is supported — headers, tables, code blocks</p>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
            {error}
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={loading || !title.trim() || !designDoc.trim()}
            className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold rounded-lg transition-all shadow-lg shadow-violet-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Creating...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Start Review
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2.5 text-white/40 hover:text-white/70 text-sm font-medium transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
