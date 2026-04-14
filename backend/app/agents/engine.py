"""
Multi-agent orchestration engine using LangGraph + Anthropic SDK.

Flow:
  Round 1: All 5 agents review the design independently (parallel)
  Round 2: Each agent reads all Round 1 responses and reacts (parallel)
  Judge:   Synthesizes the full debate into a verdict
"""
import asyncio
import json
import logging
import re
from dataclasses import dataclass, field
from typing import Any

import anthropic
from langgraph.graph import StateGraph, END

from app.agents.personas import AGENT_PERSONAS, JUDGE_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

MODEL = "claude-sonnet-4-20250514"


@dataclass
class StandupState:
    design_doc: str = ""
    round1_responses: dict[str, str] = field(default_factory=dict)
    round2_responses: dict[str, str] = field(default_factory=dict)
    judge_summary: str = ""
    skepticism_scores: dict[str, float] = field(default_factory=dict)
    user_reply: str | None = None
    extra_round_responses: dict[str, str] = field(default_factory=dict)


StreamCallback = Any  # callable(agent_role, round_number, token) -> None


def _extract_skepticism_score(text: str) -> float:
    """Extract skepticism score from agent response. Looks for patterns like 'Skepticism: 0.7' or '**Skepticism Score:** 0.7'."""
    patterns = [
        r"[Ss]kepticism[\s:]*(?:[Ss]core[\s:]*)?(\d*\.?\d+)",
        r"\*\*[Ss]kepticism.*?\*\*[\s:]*(\d*\.?\d+)",
    ]
    for pattern in patterns:
        match = re.search(pattern, text)
        if match:
            score = float(match.group(1))
            return min(max(score, 0.0), 1.0)
    return 0.5


async def _stream_agent_response(
    client: anthropic.AsyncAnthropic,
    system_prompt: str,
    user_message: str,
    agent_role: str,
    round_number: int,
    callback: StreamCallback | None = None,
) -> str:
    """Stream a single agent's response, calling callback for each token."""
    full_response = ""
    async with client.messages.stream(
        model=MODEL,
        max_tokens=1500,
        system=system_prompt,
        messages=[{"role": "user", "content": user_message}],
    ) as stream:
        async for text in stream.text_stream:
            full_response += text
            if callback:
                await callback(agent_role, round_number, text)

    return full_response


async def run_round1(
    client: anthropic.AsyncAnthropic,
    design_doc: str,
    callback: StreamCallback | None = None,
) -> dict[str, str]:
    """Round 1: All agents review the design independently and in parallel."""
    user_msg = f"""Please review the following software design document. Provide your critique from your \
specific role's perspective. At the end of your review, include your skepticism score on a new line \
in the format: **Skepticism Score:** X.X (where 0.0 = fully approve, 1.0 = hard block)

---

{design_doc}"""

    async def _run_one(role: str, persona: dict) -> tuple[str, str]:
        response = await _stream_agent_response(
            client, persona["system_prompt"], user_msg, role, 1, callback
        )
        return role, response

    tasks = [_run_one(role, persona) for role, persona in AGENT_PERSONAS.items()]
    results = await asyncio.gather(*tasks)
    return dict(results)


async def run_round2(
    client: anthropic.AsyncAnthropic,
    design_doc: str,
    round1_responses: dict[str, str],
    callback: StreamCallback | None = None,
) -> dict[str, str]:
    """Round 2: Each agent reads all Round 1 responses and reacts."""
    round1_summary = "\n\n".join(
        f"### {AGENT_PERSONAS[role]['role']} ({AGENT_PERSONAS[role]['name']}):\n{resp}"
        for role, resp in round1_responses.items()
    )

    user_msg = f"""Here is the original design document:

{design_doc}

---

Here are all the Round 1 reviews from your colleagues:

{round1_summary}

---

Now it's Round 2. You've read everyone's feedback. Please respond:
- Do you agree or disagree with specific points raised by others?
- Have other reviewers changed your opinion on anything?
- Are there new concerns that emerged from reading the other reviews?
- Update your skepticism score if it has changed.

End with: **Skepticism Score:** X.X"""

    async def _run_one(role: str, persona: dict) -> tuple[str, str]:
        response = await _stream_agent_response(
            client, persona["system_prompt"], user_msg, role, 2, callback
        )
        return role, response

    tasks = [_run_one(role, persona) for role, persona in AGENT_PERSONAS.items()]
    results = await asyncio.gather(*tasks)
    return dict(results)


async def run_judge(
    client: anthropic.AsyncAnthropic,
    design_doc: str,
    round1_responses: dict[str, str],
    round2_responses: dict[str, str],
    skepticism_scores: dict[str, float],
    callback: StreamCallback | None = None,
) -> str:
    """Judge synthesizes the full debate into a verdict."""

    def _format_round(responses: dict[str, str], round_num: int) -> str:
        return "\n\n".join(
            f"### {AGENT_PERSONAS[role]['role']} ({AGENT_PERSONAS[role]['name']}) — Round {round_num}:\n{resp}"
            for role, resp in responses.items()
        )

    scores_table = "\n".join(
        f"- {AGENT_PERSONAS[role]['role']}: {score:.1f}"
        for role, score in skepticism_scores.items()
    )

    user_msg = f"""## Original Design Document
{design_doc}

## Round 1 Reviews
{_format_round(round1_responses, 1)}

## Round 2 Reactions
{_format_round(round2_responses, 2)}

## Final Skepticism Scores
{scores_table}

Please synthesize this design review and deliver your verdict."""

    return await _stream_agent_response(
        client, JUDGE_SYSTEM_PROMPT, user_msg, "judge", 3, callback
    )


async def run_extra_round(
    client: anthropic.AsyncAnthropic,
    design_doc: str,
    all_prior_responses: dict[int, dict[str, str]],
    user_reply: str,
    callback: StreamCallback | None = None,
) -> dict[str, str]:
    """Extra round triggered by user reply. Agents respond to user's follow-up."""
    prior_summary = ""
    for round_num in sorted(all_prior_responses.keys()):
        responses = all_prior_responses[round_num]
        prior_summary += f"\n\n## Round {round_num}\n"
        prior_summary += "\n\n".join(
            f"### {AGENT_PERSONAS.get(role, {}).get('role', role)}:\n{resp}"
            for role, resp in responses.items()
        )

    user_msg = f"""Here is the original design document:

{design_doc}

---

Here is the discussion so far:
{prior_summary}

---

The author of the design has responded with the following:

> {user_reply}

Please react to the author's response. Address their points, update your assessment if warranted, \
and provide your updated skepticism score.

End with: **Skepticism Score:** X.X"""

    round_num = max(all_prior_responses.keys()) + 1

    async def _run_one(role: str, persona: dict) -> tuple[str, str]:
        response = await _stream_agent_response(
            client, persona["system_prompt"], user_msg, role, round_num, callback
        )
        return role, response

    tasks = [_run_one(role, persona) for role, persona in AGENT_PERSONAS.items()]
    results = await asyncio.gather(*tasks)
    return dict(results)


def build_standup_graph():
    """Build the LangGraph state machine for the standup flow."""

    def to_dict(state: StandupState) -> dict:
        return {
            "design_doc": state.design_doc,
            "round1_responses": state.round1_responses,
            "round2_responses": state.round2_responses,
            "judge_summary": state.judge_summary,
            "skepticism_scores": state.skepticism_scores,
        }

    workflow = StateGraph(dict)

    async def round1_node(state: dict) -> dict:
        client = anthropic.AsyncAnthropic()
        responses = await run_round1(client, state["design_doc"])
        scores = {role: _extract_skepticism_score(resp) for role, resp in responses.items()}
        return {"round1_responses": responses, "skepticism_scores": scores}

    async def round2_node(state: dict) -> dict:
        client = anthropic.AsyncAnthropic()
        responses = await run_round2(client, state["design_doc"], state["round1_responses"])
        scores = {role: _extract_skepticism_score(resp) for role, resp in responses.items()}
        return {"round2_responses": responses, "skepticism_scores": scores}

    async def judge_node(state: dict) -> dict:
        client = anthropic.AsyncAnthropic()
        summary = await run_judge(
            client,
            state["design_doc"],
            state["round1_responses"],
            state["round2_responses"],
            state["skepticism_scores"],
        )
        return {"judge_summary": summary}

    workflow.add_node("round1", round1_node)
    workflow.add_node("round2", round2_node)
    workflow.add_node("judge", judge_node)

    workflow.set_entry_point("round1")
    workflow.add_edge("round1", "round2")
    workflow.add_edge("round2", "judge")
    workflow.add_edge("judge", END)

    return workflow.compile()
