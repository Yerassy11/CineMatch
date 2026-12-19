from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, Field, StringConstraints

from .common import Input, Language, ShortText


ProfileTheme = Literal["wine", "night", "forest", "amber"]
BioText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=240, pattern=r"^[^\x00]*$")]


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
    bio: BioText | None = None
    theme: ProfileTheme | None = None


class Profile(BaseModel):
    id: int
    email: EmailStr
    display_name: str
    language: Language
    role: Literal["user", "admin"]
    bio: str = ""
    theme: ProfileTheme = "wine"


class SessionToken(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
