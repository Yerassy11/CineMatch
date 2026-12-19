from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, Field

from .common import Input, Language, ShortText


class Credentials(Input):
    email: Annotated[EmailStr, Field(max_length=254)]
    password: Annotated[str, Field(min_length=1, max_length=128)]


class Register(Credentials):
    password: Annotated[str, Field(min_length=10, max_length=128)]
    display_name: ShortText
    language: Language = "ru"


class ProfileUpdate(Input):
    display_name: ShortText
    language: Language


class Profile(BaseModel):
    id: int
    email: EmailStr
    display_name: str
    language: Language
    role: Literal["user", "admin"]


class SessionToken(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
