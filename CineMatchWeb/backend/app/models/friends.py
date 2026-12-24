from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from .common import Input, RecordId


class PublicUser(BaseModel):
    id: int
    display_name: str


class FriendRequestInput(Input):
    user_id: RecordId


class FriendRequest(BaseModel):
    id: int
    sender_id: int
    recipient_id: int
    status: Literal["pending", "accepted"]
    created_at: datetime


class FriendRequestEntry(FriendRequest):
    other_user: PublicUser
