from datetime import datetime

from pydantic import BaseModel


class SessionCreate(BaseModel):
    title: str
    design_doc: str


class SessionUpdate(BaseModel):
    title: str | None = None
    design_doc: str | None = None


class AgentResponseOut(BaseModel):
    id: int
    agent_role: str
    round_number: int
    content: str
    skepticism_score: float
    created_at: datetime

    model_config = {"from_attributes": True}


class SessionOut(BaseModel):
    id: int
    title: str
    design_doc: str
    status: str
    judge_summary: str | None
    created_at: datetime
    updated_at: datetime
    responses: list[AgentResponseOut] = []

    model_config = {"from_attributes": True}


class SessionListOut(BaseModel):
    id: int
    title: str
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class UserReplyRequest(BaseModel):
    message: str
