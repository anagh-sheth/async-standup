from datetime import datetime, timezone

from sqlalchemy import String, Text, Integer, Float, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class StandupSession(Base):
    __tablename__ = "standup_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    design_doc: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending, running, completed
    judge_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    responses: Mapped[list["AgentResponse"]] = relationship(
        back_populates="session", cascade="all, delete-orphan", order_by="AgentResponse.id"
    )


class AgentResponse(Base):
    __tablename__ = "agent_responses"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("standup_sessions.id", ondelete="CASCADE"), index=True
    )
    agent_role: Mapped[str] = mapped_column(String(50))  # backend_lead, security, pm, sre, junior_dev
    round_number: Mapped[int] = mapped_column(Integer)  # 1, 2, or 3 (judge)
    content: Mapped[str] = mapped_column(Text)
    skepticism_score: Mapped[float] = mapped_column(Float, default=0.5)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    session: Mapped["StandupSession"] = relationship(back_populates="responses")
