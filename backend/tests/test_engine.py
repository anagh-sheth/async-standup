"""
Unit tests for the agent orchestration engine.

Strategy: mock the Anthropic client so tests run instantly with no API calls.
We test the logic — parallel execution, score extraction, message construction,
callback invocation — not the LLM output itself.
"""
import asyncio
from unittest.mock import AsyncMock, MagicMock, patch, call
import pytest

from app.agents.engine import (
    _extract_skepticism_score,
    _stream_agent_response,
    run_round1,
    run_round2,
    run_judge,
    run_extra_round,
)
from app.agents.personas import AGENT_PERSONAS


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def make_mock_client(response_text: str = "Great design. **Skepticism Score:** 0.3") -> MagicMock:
    """Return a mock Anthropic client whose stream yields the given text char-by-char."""
    async def fake_text_stream():
        for char in response_text:
            yield char

    stream_cm = MagicMock()
    stream_cm.__aenter__ = AsyncMock(return_value=stream_cm)
    stream_cm.__aexit__ = AsyncMock(return_value=False)
    stream_cm.text_stream = fake_text_stream()

    client = MagicMock()
    client.messages.stream.return_value = stream_cm
    return client


# ---------------------------------------------------------------------------
# _extract_skepticism_score
# ---------------------------------------------------------------------------

class TestExtractSkepticismScore:
    def test_bold_markdown_format(self):
        text = "Good overall.\n\n**Skepticism Score:** 0.7"
        assert _extract_skepticism_score(text) == 0.7

    def test_plain_format(self):
        text = "I have concerns. Skepticism: 0.85"
        assert _extract_skepticism_score(text) == 0.85

    def test_score_zero(self):
        text = "Looks great! **Skepticism Score:** 0.0"
        assert _extract_skepticism_score(text) == 0.0

    def test_score_one(self):
        text = "Hard block. **Skepticism Score:** 1.0"
        assert _extract_skepticism_score(text) == 1.0

    def test_clamps_above_one(self):
        # Malformed LLM output — should clamp to 1.0
        text = "Skepticism Score: 1.5"
        assert _extract_skepticism_score(text) == 1.0

    def test_clamps_below_zero(self):
        text = "Skepticism Score: -0.2"
        assert _extract_skepticism_score(text) == 0.0

    def test_missing_score_returns_default(self):
        text = "This design looks fine to me. No concerns."
        assert _extract_skepticism_score(text) == 0.5

    def test_integer_score(self):
        text = "**Skepticism Score:** 1"
        assert _extract_skepticism_score(text) == 1.0

    def test_score_in_middle_of_text(self):
        text = "Some feedback here.\n**Skepticism Score:** 0.4\nMore text after."
        assert _extract_skepticism_score(text) == 0.4


# ---------------------------------------------------------------------------
# _stream_agent_response
# ---------------------------------------------------------------------------

class TestStreamAgentResponse:
    @pytest.mark.asyncio
    async def test_returns_full_response(self):
        expected = "Hello world. **Skepticism Score:** 0.5"
        client = make_mock_client(expected)

        result = await _stream_agent_response(
            client, "system prompt", "user message", "backend_lead", 1
        )
        assert result == expected

    @pytest.mark.asyncio
    async def test_callback_called_for_each_token(self):
        text = "ABC"
        client = make_mock_client(text)
        received: list[tuple] = []

        async def cb(role, round_num, token):
            received.append((role, round_num, token))

        await _stream_agent_response(
            client, "sys", "msg", "security_engineer", 2, callback=cb
        )

        assert len(received) == 3  # one per character
        assert all(r[0] == "security_engineer" for r in received)
        assert all(r[1] == 2 for r in received)
        assert [r[2] for r in received] == ["A", "B", "C"]

    @pytest.mark.asyncio
    async def test_no_callback_does_not_raise(self):
        client = make_mock_client("response text")
        # Should not raise even with no callback
        result = await _stream_agent_response(
            client, "sys", "msg", "pm", 1, callback=None
        )
        assert result == "response text"

    @pytest.mark.asyncio
    async def test_passes_correct_model_and_params(self):
        client = make_mock_client("ok")
        await _stream_agent_response(client, "my system", "my user msg", "sre", 1)

        client.messages.stream.assert_called_once()
        call_kwargs = client.messages.stream.call_args.kwargs
        assert call_kwargs["model"] == "claude-sonnet-4-20250514"
        assert call_kwargs["system"] == "my system"
        assert call_kwargs["messages"] == [{"role": "user", "content": "my user msg"}]
        assert call_kwargs["max_tokens"] == 1500


# ---------------------------------------------------------------------------
# run_round1
# ---------------------------------------------------------------------------

class TestRunRound1:
    @pytest.mark.asyncio
    async def test_returns_response_for_all_agents(self):
        client = make_mock_client("Looks good. **Skepticism Score:** 0.2")
        # Each call to stream() returns a fresh mock
        responses = await run_round1(client, "# My Design Doc")

        assert set(responses.keys()) == set(AGENT_PERSONAS.keys())
        for role, text in responses.items():
            assert isinstance(text, str)
            assert len(text) > 0

    @pytest.mark.asyncio
    async def test_design_doc_included_in_message(self):
        client = make_mock_client("feedback")
        design_doc = "# Feature: Rate Limiting"

        # Patch _stream_agent_response to capture calls
        captured_messages = []
        original = __import__(
            "app.agents.engine", fromlist=["_stream_agent_response"]
        )._stream_agent_response

        async def capturing_stream(c, system, user_msg, role, round_num, callback=None):
            captured_messages.append(user_msg)
            return f"Response for {role}. **Skepticism Score:** 0.5"

        with patch("app.agents.engine._stream_agent_response", capturing_stream):
            await run_round1(client, design_doc)

        assert all(design_doc in msg for msg in captured_messages)

    @pytest.mark.asyncio
    async def test_callback_propagated(self):
        client = make_mock_client("ok **Skepticism Score:** 0.5")
        callback_calls = []

        async def cb(role, round_num, token):
            callback_calls.append((role, round_num))

        await run_round1(client, "design doc", callback=cb)
        # Callback should have been called (at least once per agent)
        assert len(callback_calls) > 0

    @pytest.mark.asyncio
    async def test_runs_all_agents_in_parallel(self):
        """Verify all 5 agents are launched as concurrent tasks."""
        start_times: list[float] = []
        import time

        async def slow_stream(c, system, user_msg, role, round_num, callback=None):
            start_times.append(time.monotonic())
            await asyncio.sleep(0.05)
            return f"done. **Skepticism Score:** 0.5"

        with patch("app.agents.engine._stream_agent_response", slow_stream):
            client = MagicMock()
            t0 = asyncio.get_event_loop().time()
            await run_round1(client, "doc")
            elapsed = asyncio.get_event_loop().time() - t0

        # 5 agents × 50ms each = 250ms sequentially, but parallel should be ~50ms
        assert elapsed < 0.2, f"Expected parallel execution, took {elapsed:.2f}s"
        assert len(start_times) == 5


# ---------------------------------------------------------------------------
# run_round2
# ---------------------------------------------------------------------------

class TestRunRound2:
    @pytest.mark.asyncio
    async def test_includes_round1_responses_in_message(self):
        captured = []

        async def capturing_stream(c, system, user_msg, role, round_num, callback=None):
            captured.append(user_msg)
            return "Round 2 take. **Skepticism Score:** 0.6"

        round1 = {
            "backend_lead": "Backend says X",
            "security_engineer": "Security says Y",
            "pm": "PM says Z",
            "sre": "SRE says W",
            "junior_dev": "Junior says V",
        }

        with patch("app.agents.engine._stream_agent_response", capturing_stream):
            await run_round2(MagicMock(), "design doc", round1)

        # Every agent message should contain other agents' round 1 responses
        for msg in captured:
            assert "Backend says X" in msg
            assert "Security says Y" in msg

    @pytest.mark.asyncio
    async def test_returns_all_agent_keys(self):
        async def fake_stream(c, system, user_msg, role, round_num, callback=None):
            return f"{role} responded. **Skepticism Score:** 0.4"

        round1 = {role: "r1 response" for role in AGENT_PERSONAS}

        with patch("app.agents.engine._stream_agent_response", fake_stream):
            result = await run_round2(MagicMock(), "doc", round1)

        assert set(result.keys()) == set(AGENT_PERSONAS.keys())


# ---------------------------------------------------------------------------
# run_judge
# ---------------------------------------------------------------------------

class TestRunJudge:
    @pytest.mark.asyncio
    async def test_judge_receives_both_rounds(self):
        captured_msg = []

        async def fake_stream(c, system, user_msg, role, round_num, callback=None):
            captured_msg.append(user_msg)
            return "## Verdict: APPROVED\n\nAll good."

        round1 = {role: f"r1_{role}" for role in AGENT_PERSONAS}
        round2 = {role: f"r2_{role}" for role in AGENT_PERSONAS}
        scores = {role: 0.3 for role in AGENT_PERSONAS}

        with patch("app.agents.engine._stream_agent_response", fake_stream):
            result = await run_judge(MagicMock(), "doc", round1, round2, scores)

        assert len(captured_msg) == 1
        msg = captured_msg[0]
        # Both rounds should be in the judge's context
        assert "r1_backend_lead" in msg
        assert "r2_backend_lead" in msg
        assert result == "## Verdict: APPROVED\n\nAll good."

    @pytest.mark.asyncio
    async def test_skepticism_scores_included(self):
        captured_msg = []

        async def fake_stream(c, system, user_msg, role, round_num, callback=None):
            captured_msg.append(user_msg)
            return "verdict"

        scores = {"backend_lead": 0.8, "security_engineer": 0.9}

        with patch("app.agents.engine._stream_agent_response", fake_stream):
            await run_judge(MagicMock(), "doc", {}, {}, scores)

        assert "0.8" in captured_msg[0]
        assert "0.9" in captured_msg[0]


# ---------------------------------------------------------------------------
# run_extra_round
# ---------------------------------------------------------------------------

class TestRunExtraRound:
    @pytest.mark.asyncio
    async def test_user_reply_included_in_message(self):
        captured = []

        async def fake_stream(c, system, user_msg, role, round_num, callback=None):
            captured.append(user_msg)
            return "updated take. **Skepticism Score:** 0.3"

        prior = {1: {"backend_lead": "r1"}, 2: {"backend_lead": "r2"}}

        with patch("app.agents.engine._stream_agent_response", fake_stream):
            await run_extra_round(MagicMock(), "doc", prior, "Actually I addressed that concern.")

        assert all("Actually I addressed that concern." in msg for msg in captured)

    @pytest.mark.asyncio
    async def test_round_number_increments(self):
        round_numbers = []

        async def fake_stream(c, system, user_msg, role, round_num, callback=None):
            round_numbers.append(round_num)
            return "ok **Skepticism Score:** 0.5"

        prior = {1: {r: "x" for r in AGENT_PERSONAS}, 2: {r: "y" for r in AGENT_PERSONAS}}

        with patch("app.agents.engine._stream_agent_response", fake_stream):
            await run_extra_round(MagicMock(), "doc", prior, "my reply")

        # All agents should receive round number 3 (max prior + 1)
        assert all(n == 3 for n in round_numbers)

    @pytest.mark.asyncio
    async def test_returns_all_agent_keys(self):
        async def fake_stream(c, system, user_msg, role, round_num, callback=None):
            return f"{role} extra round. **Skepticism Score:** 0.5"

        prior = {1: {r: "r1" for r in AGENT_PERSONAS}}

        with patch("app.agents.engine._stream_agent_response", fake_stream):
            result = await run_extra_round(MagicMock(), "doc", prior, "reply")

        assert set(result.keys()) == set(AGENT_PERSONAS.keys())


# ---------------------------------------------------------------------------
# Persona sanity checks
# ---------------------------------------------------------------------------

class TestPersonas:
    def test_all_five_agents_present(self):
        expected = {"backend_lead", "security_engineer", "pm", "sre", "junior_dev"}
        assert set(AGENT_PERSONAS.keys()) == expected

    def test_each_persona_has_required_fields(self):
        required = {"name", "role", "avatar", "color", "system_prompt"}
        for role, persona in AGENT_PERSONAS.items():
            missing = required - set(persona.keys())
            assert not missing, f"{role} is missing fields: {missing}"

    def test_system_prompts_are_non_trivial(self):
        for role, persona in AGENT_PERSONAS.items():
            assert len(persona["system_prompt"]) > 200, \
                f"{role} system prompt is suspiciously short"

    def test_skepticism_scoring_guidance_in_prompts(self):
        for role, persona in AGENT_PERSONAS.items():
            assert "skepticism" in persona["system_prompt"].lower(), \
                f"{role} prompt doesn't mention skepticism scoring"
