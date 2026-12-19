from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, StringConstraints, computed_field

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


class ProfileAppearance(BaseModel):
    id: int
    avatar_version: UUID | None = Field(default=None, exclude=True)

    @computed_field
    @property
    def avatar_url(self) -> str | None:
        if self.avatar_version is not None:
            return f"/api/v1/profiles/{self.id}/avatar/{self.avatar_version}"
        return None


class Profile(ProfileAppearance):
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
