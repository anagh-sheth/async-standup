"""WebSocket endpoint for real-time standup streaming."""
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import decode_token
from app.core.database import async_session
from app.core.redis import redis_client
from app.models.session import StandupSession
from app.services.standup_service import run_full_standup, run_user_reply_round

logger = logging.getLogger(__name__)
router = APIRouter()


@router.websocket("/ws/standup/{session_id}")
async def standup_websocket(websocket: WebSocket, session_id: int):
    # Authenticate via query param token
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=4001, reason="Missing token")
        return

    try:
        user_id = decode_token(token)
    except Exception:
        await websocket.close(code=4001, reason="Invalid token")
        return

    await websocket.accept()

    # Track connection in Redis
    ws_key = f"ws:session:{session_id}:user:{user_id}"
    await redis_client.set(ws_key, "connected", ex=3600)

    async def stream_callback(agent_role: str, round_number: int, token_text: str):
        """Send each token to the WebSocket client."""
        try:
            msg = json.dumps({
                "type": "token",
                "agent_role": agent_role,
                "round": round_number,
                "content": token_text,
            })
            await websocket.send_text(msg)
        except Exception:
            pass

    try:
        async with async_session() as db:
            # Verify session belongs to user
            result = await db.execute(
                select(StandupSession).where(
                    StandupSession.id == session_id,
                    StandupSession.user_id == user_id,
                )
            )
            session = result.scalar_one_or_none()
            if not session:
                await websocket.send_text(
                    json.dumps({"type": "error", "content": "Session not found"})
                )
                await websocket.close()
                return

            # If session hasn't run yet, start the standup
            if session.status == "pending":
                await websocket.send_text(
                    json.dumps({"type": "status", "content": "starting"})
                )
                await run_full_standup(db, session, callback=stream_callback)
                await websocket.send_text(
                    json.dumps({"type": "status", "content": "completed"})
                )
            elif session.status == "completed":
                await websocket.send_text(
                    json.dumps({"type": "status", "content": "already_completed"})
                )

            # Listen for user replies (follow-up rounds)
            while True:
                data = await websocket.receive_text()
                msg = json.loads(data)

                if msg.get("type") == "user_reply":
                    user_reply = msg.get("content", "")
                    if not user_reply.strip():
                        continue

                    await websocket.send_text(
                        json.dumps({"type": "status", "content": "processing_reply"})
                    )

                    # Refresh session
                    await db.refresh(session)
                    await run_user_reply_round(
                        db, session, user_reply, callback=stream_callback
                    )

                    await websocket.send_text(
                        json.dumps({"type": "status", "content": "reply_complete"})
                    )

                elif msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected: session={session_id} user={user_id}")
    except Exception as e:
        logger.exception(f"WebSocket error: {e}")
        try:
            await websocket.send_text(
                json.dumps({"type": "error", "content": str(e)})
            )
        except Exception:
            pass
    finally:
        await redis_client.delete(ws_key)
