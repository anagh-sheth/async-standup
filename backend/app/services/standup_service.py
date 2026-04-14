"""Service layer for running standups and persisting results."""
import json
import logging

import anthropic
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.engine import (
    run_round1,
    run_round2,
    run_judge,
    run_extra_round,
    _extract_skepticism_score,
    StreamCallback,
)
from app.agents.personas import AGENT_PERSONAS
from app.models.session import StandupSession, AgentResponse

logger = logging.getLogger(__name__)


async def get_session_with_responses(db: AsyncSession, session_id: int) -> StandupSession | None:
    result = await db.execute(
        select(StandupSession)
        .options(selectinload(StandupSession.responses))
        .where(StandupSession.id == session_id)
    )
    return result.scalar_one_or_none()


async def run_full_standup(
    db: AsyncSession,
    session: StandupSession,
    callback: StreamCallback | None = None,
) -> StandupSession:
    """Execute the full standup: Round 1 -> Round 2 -> Judge."""
    client = anthropic.AsyncAnthropic()

    session.status = "running"
    await db.commit()

    # Round 1
    if callback:
        await callback("system", 0, json.dumps({"event": "round_start", "round": 1}) + "\n")

    round1 = await run_round1(client, session.design_doc, callback)

    for role, content in round1.items():
        score = _extract_skepticism_score(content)
        db.add(AgentResponse(
            session_id=session.id,
            agent_role=role,
            round_number=1,
            content=content,
            skepticism_score=score,
        ))
    await db.commit()

    # Round 2
    if callback:
        await callback("system", 0, json.dumps({"event": "round_start", "round": 2}) + "\n")

    round2 = await run_round2(client, session.design_doc, round1, callback)

    skepticism_scores = {}
    for role, content in round2.items():
        score = _extract_skepticism_score(content)
        skepticism_scores[role] = score
        db.add(AgentResponse(
            session_id=session.id,
            agent_role=role,
            round_number=2,
            content=content,
            skepticism_score=score,
        ))
    await db.commit()

    # Judge
    if callback:
        await callback("system", 0, json.dumps({"event": "round_start", "round": 3}) + "\n")

    judge_summary = await run_judge(
        client, session.design_doc, round1, round2, skepticism_scores, callback
    )

    db.add(AgentResponse(
        session_id=session.id,
        agent_role="judge",
        round_number=3,
        content=judge_summary,
        skepticism_score=0.0,
    ))

    session.judge_summary = judge_summary
    session.status = "completed"
    await db.commit()

    if callback:
        await callback("system", 0, json.dumps({"event": "standup_complete"}) + "\n")

    return session


async def run_user_reply_round(
    db: AsyncSession,
    session: StandupSession,
    user_reply: str,
    callback: StreamCallback | None = None,
) -> dict[str, str]:
    """Run an extra round in response to a user reply."""
    client = anthropic.AsyncAnthropic()

    # Build prior responses from DB
    loaded = await get_session_with_responses(db, session.id)
    all_prior: dict[int, dict[str, str]] = {}
    for resp in loaded.responses:
        if resp.agent_role == "judge":
            continue
        all_prior.setdefault(resp.round_number, {})[resp.agent_role] = resp.content

    next_round = max(all_prior.keys()) + 1 if all_prior else 4

    if callback:
        await callback(
            "system", 0,
            json.dumps({"event": "round_start", "round": next_round}) + "\n",
        )

    responses = await run_extra_round(
        client, session.design_doc, all_prior, user_reply, callback
    )

    for role, content in responses.items():
        score = _extract_skepticism_score(content)
        db.add(AgentResponse(
            session_id=session.id,
            agent_role=role,
            round_number=next_round,
            content=content,
            skepticism_score=score,
        ))
    await db.commit()

    if callback:
        await callback("system", 0, json.dumps({"event": "round_complete", "round": next_round}) + "\n")

    return responses
