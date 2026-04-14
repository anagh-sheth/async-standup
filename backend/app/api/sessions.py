from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload, lazyload

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.session import StandupSession
from app.models.user import User
from app.schemas.session import SessionCreate, SessionUpdate, SessionOut, SessionListOut

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.post("/", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
async def create_session(
    body: SessionCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    session = StandupSession(user_id=user.id, title=body.title, design_doc=body.design_doc)
    db.add(session)
    await db.commit()

    result = await db.execute(
        select(StandupSession)
        .options(selectinload(StandupSession.responses))
        .where(StandupSession.id == session.id)
    )
    return result.scalar_one()


@router.get("/", response_model=list[SessionListOut])
async def list_sessions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(StandupSession)
        .where(StandupSession.user_id == user.id)
        .order_by(StandupSession.created_at.desc())
    )
    return result.scalars().all()


@router.get("/{session_id}", response_model=SessionOut)
async def get_session(
    session_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(StandupSession)
        .options(selectinload(StandupSession.responses))
        .where(StandupSession.id == session_id, StandupSession.user_id == user.id)
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@router.patch("/{session_id}", response_model=SessionOut)
async def update_session(
    session_id: int,
    body: SessionUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(StandupSession).where(
            StandupSession.id == session_id, StandupSession.user_id == user.id
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status != "pending":
        raise HTTPException(status_code=400, detail="Cannot edit a session that has started")

    if body.title is not None:
        session.title = body.title
    if body.design_doc is not None:
        session.design_doc = body.design_doc

    await db.commit()
    await db.refresh(session)
    return session


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(StandupSession).where(
            StandupSession.id == session_id, StandupSession.user_id == user.id
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    await db.delete(session)
    await db.commit()
