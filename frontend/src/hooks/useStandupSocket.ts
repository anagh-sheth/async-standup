import { useEffect, useRef, useState, useCallback } from "react";
import { StreamToken, AGENTS } from "../types";

interface AgentStream {
  [agentRole: string]: string;
}

interface StandupStreamState {
  round1: AgentStream;
  round2: AgentStream;
  judge: string;
  extraRounds: { [roundNum: number]: AgentStream };
  currentRound: number;
  status: string;
  connected: boolean;
  sendReply: (message: string) => void;
}

export function useStandupSocket(
  sessionId: number | null,
  token: string | null
): StandupStreamState {
  const wsRef = useRef<WebSocket | null>(null);
  const [round1, setRound1] = useState<AgentStream>({});
  const [round2, setRound2] = useState<AgentStream>({});
  const [judge, setJudge] = useState("");
  const [extraRounds, setExtraRounds] = useState<{ [n: number]: AgentStream }>({});
  const [currentRound, setCurrentRound] = useState(0);
  const [status, setStatus] = useState("idle");
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!sessionId || !token) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const ws = new WebSocket(`${protocol}//${host}/ws/standup/${sessionId}?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);

    ws.onmessage = (event) => {
      const msg: StreamToken = JSON.parse(event.data);

      if (msg.type === "token") {
        const role = msg.agent_role!;
        const round = msg.round!;
        const text = msg.content;

        if (role === "system") {
          // System events (round_start, etc.)
          try {
            const sysEvent = JSON.parse(text);
            if (sysEvent.event === "round_start") {
              setCurrentRound(sysEvent.round);
            }
          } catch {}
          return;
        }

        if (role === "judge") {
          setJudge((prev) => prev + text);
        } else if (round === 1) {
          setRound1((prev) => ({ ...prev, [role]: (prev[role] || "") + text }));
        } else if (round === 2) {
          setRound2((prev) => ({ ...prev, [role]: (prev[role] || "") + text }));
        } else {
          setExtraRounds((prev) => ({
            ...prev,
            [round]: { ...(prev[round] || {}), [role]: ((prev[round] || {})[role] || "") + text },
          }));
        }
      } else if (msg.type === "status") {
        setStatus(msg.content);
      } else if (msg.type === "error") {
        setStatus(`error: ${msg.content}`);
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [sessionId, token]);

  const sendReply = useCallback((message: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "user_reply", content: message }));
    }
  }, []);

  return { round1, round2, judge, extraRounds, currentRound, status, connected, sendReply };
}
