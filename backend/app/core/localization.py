from typing import Annotated

from fastapi import Depends, Query, Request

from ..models.common import Language


MESSAGES = {
    "en": {
        "assistant_not_configured": "The assistant has not been configured.",
        "assistant_unavailable": "The assistant is temporarily unavailable.",
        "premium_required": "Activate Premium to watch this clip.",
        "authentication_required": "Sign in to continue.",
        "invalid_credentials": "The email or password is incorrect.",
        "admin_required": "Administrator access is required.",
        "email_in_use": "This email is already registered.",
        "genre_in_use": "Move the movies to another genre before deleting this genre.",
        "duplicate_genre": "A genre with this name already exists.",
        "genre_not_found": "Genre not found.",
        "movie_not_found": "Movie not found.",
        "clip_not_found": "Clip not found.",
        "media_not_found": "The MP4 file is unavailable.",
        "invalid_position": "The playback position exceeds the clip duration.",
        "invalid_request": "Check the request fields.",
        "not_found": "Resource not found.",
        "method_not_allowed": "This HTTP method is unavailable for this resource.",
        "request_failed": "The request could not be completed.",
    },
    "ru": {
        "assistant_not_configured": "Ассистент ещё не настроен.",
        "assistant_unavailable": "Ассистент временно недоступен.",
        "premium_required": "Активируйте Премиум для просмотра этого фрагмента.",
        "authentication_required": "Войдите, чтобы продолжить.",
        "invalid_credentials": "Неверный адрес электронной почты или пароль.",
        "admin_required": "Требуется доступ администратора.",
        "email_in_use": "Этот адрес электронной почты уже зарегистрирован.",
        "genre_in_use": "Перенесите фильмы в другой жанр перед удалением этого жанра.",
        "duplicate_genre": "Жанр с таким названием уже существует.",
        "genre_not_found": "Жанр не найден.",
        "movie_not_found": "Фильм не найден.",
        "clip_not_found": "Фрагмент не найден.",
        "media_not_found": "Файл MP4 недоступен.",
        "invalid_position": "Позиция просмотра превышает длительность фрагмента.",
        "invalid_request": "Проверьте поля запроса.",
        "not_found": "Ресурс не найден.",
        "method_not_allowed": "Этот метод HTTP недоступен для ресурса.",
        "request_failed": "Не удалось выполнить запрос.",
    },
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, *, authenticate: bool = False):
        self.status = status
        self.code = code
        self.headers = {"WWW-Authenticate": "Bearer"} if authenticate else None


def select_language(request: Request) -> Language:
    explicit = request.query_params.get("lang")
    if explicit in ("en", "ru"):
        return explicit

    preferences = []
    for item in request.headers.get("accept-language", "").split(","):
        tag, _, weight = item.partition(";")
        code = tag.strip().lower().split("-")[0]
        if code not in ("ru", "en"):
            continue
        try:
            quality = 1.0 if not weight else float(weight.strip().removeprefix("q="))
        except ValueError:
            continue
        if 0 < quality <= 1:
            preferences.append((quality, code))
    return max(preferences, key=lambda item: item[0])[1] if preferences else "ru"


def locale(
    request: Request,
    lang: Annotated[Language | None, Query(description="Overrides Accept-Language")] = None,
) -> Language:
    return request.state.language


Locale = Annotated[Language, Depends(locale)]
