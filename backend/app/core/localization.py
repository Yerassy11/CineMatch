from typing import Annotated

from fastapi import Depends, Query, Request

from ..models.common import LANGUAGES, Language


MESSAGES = {
    "en": {
        "avatar_invalid": "Choose a valid JPG, PNG, or WebP image.",
        "avatar_not_found": "Avatar not found.",
        "avatar_too_large": "The avatar must be at most 3 MB and 12 megapixels.",
        "poster_not_found": "Poster file not found.",
        "user_not_found": "User not found.",
        "notification_not_found": "Notification not found.",
        "room_not_found": "The watch room is closed or unavailable.",
        "room_host_required": "Only the host can change the room invitation.",
        "room_full": "The guest seat is already taken.",
        "friend_request_not_found": "Friend request not found.",
        "friend_request_self": "You cannot send a friend request to yourself.",
        "friend_request_exists": "You already have a friendship or an incoming request from this user.",
        "friend_not_found": "Friend not found.",
        "checkout_not_found": "Payment session not found.",
        "checkout_closed": "This payment session has already been closed.",
        "database_busy": "The database is busy. Try again shortly.",
        "assistant_not_configured": "The assistant has not been configured.",
        "assistant_unavailable": "The assistant is temporarily unavailable.",
        "premium_required": "Activate Premium to watch this clip.",
        "authentication_required": "Sign in to continue.",
        "invalid_credentials": "The email or password is incorrect.",
        "rate_limited": "Too many requests. Try again later.",
        "admin_required": "Administrator access is required.",
        "admin_self_change": "You cannot demote or delete your own administrator account.",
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
        "avatar_invalid": "Выбери изображение в формате JPG, PNG или WebP.",
        "avatar_not_found": "Аватар не найден.",
        "avatar_too_large": "Аватар должен занимать не больше 3 МБ и 12 мегапикселей.",
        "poster_not_found": "Файл обложки не найден.",
        "user_not_found": "Пользователь не найден.",
        "notification_not_found": "Уведомление не найдено.",
        "room_not_found": "Комната закрыта или недоступна.",
        "room_host_required": "Менять приглашение в комнату может только ведущий.",
        "room_full": "Место гостя уже занято.",
        "friend_request_not_found": "Заявка в друзья не найдена.",
        "friend_request_self": "Нельзя отправить заявку в друзья самому себе.",
        "friend_request_exists": "Этот пользователь уже у вас в друзьях или отправил вам заявку.",
        "friend_not_found": "Друг не найден.",
        "checkout_not_found": "Сессия оплаты не найдена.",
        "checkout_closed": "Эта сессия оплаты уже закрыта.",
        "database_busy": "База данных занята. Повторите запрос чуть позже.",
        "assistant_not_configured": "Ассистент ещё не настроен.",
        "assistant_unavailable": "Ассистент временно недоступен.",
        "premium_required": "Активируйте Премиум для просмотра этого фрагмента.",
        "authentication_required": "Войдите, чтобы продолжить.",
        "invalid_credentials": "Неверный адрес электронной почты или пароль.",
        "rate_limited": "Слишком много запросов. Попробуйте позже.",
        "admin_required": "Требуется доступ администратора.",
        "admin_self_change": "Нельзя понизить роль или удалить собственный аккаунт администратора.",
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
    "kk": {
        "avatar_invalid": "JPG, PNG немесе WebP пішіміндегі суретті таңда.",
        "avatar_not_found": "Аватар табылмады.",
        "avatar_too_large": "Аватардың көлемі 3 МБ және 12 мегапиксельден аспауға тиіс.",
        "poster_not_found": "Мұқаба файлы табылмады.",
        "user_not_found": "Пайдаланушы табылмады.",
        "notification_not_found": "Хабарландыру табылмады.",
        "room_not_found": "Бөлме жабық немесе қолжетімсіз.",
        "room_host_required": "Бөлме шақыруын тек жүргізуші өзгерте алады.",
        "room_full": "Қонақ орны бос емес.",
        "friend_request_not_found": "Достық өтінімі табылмады.",
        "friend_request_self": "Өзіңізге достық өтінімін жібере алмайсыз.",
        "friend_request_exists": "Бұл пайдаланушы достарыңыздың тізімінде бар немесе сізге өтінім жіберген.",
        "friend_not_found": "Дос табылмады.",
        "checkout_not_found": "Төлем сессиясы табылмады.",
        "checkout_closed": "Бұл төлем сессиясы жабылған.",
        "database_busy": "Дерекқор бос емес. Сұрауды сәл кейінірек қайталаңыз.",
        "assistant_not_configured": "Көмекші әлі бапталмаған.",
        "assistant_unavailable": "Көмекші уақытша қолжетімсіз.",
        "premium_required": "Бұл үзіндіні көру үшін Премиум жазылымын іске қосыңыз.",
        "authentication_required": "Жалғастыру үшін аккаунтыңызға кіріңіз.",
        "invalid_credentials": "Электрондық пошта мекенжайы немесе құпиясөз қате.",
        "rate_limited": "Сұраулар тым көп. Кейінірек қайталап көріңіз.",
        "admin_required": "Әкімші құқығы қажет.",
        "admin_self_change": "Өз әкімші аккаунтыңыздың рөлін төмендетуге немесе оны жоюға болмайды.",
        "email_in_use": "Бұл электрондық пошта мекенжайы тіркелген.",
        "genre_in_use": "Бұл жанрды жоймас бұрын фильмдерді басқа жанрға ауыстырыңыз.",
        "duplicate_genre": "Мұндай атауы бар жанр бұрыннан бар.",
        "genre_not_found": "Жанр табылмады.",
        "movie_not_found": "Фильм табылмады.",
        "clip_not_found": "Үзінді табылмады.",
        "media_not_found": "MP4 файлы қолжетімсіз.",
        "invalid_position": "Көрсетілген уақыт үзіндінің ұзақтығынан асып кетті.",
        "invalid_request": "Сұрау өрістерін тексеріңіз.",
        "not_found": "Ресурс табылмады.",
        "method_not_allowed": "Бұл ресурс үшін HTTP әдісі қолжетімсіз.",
        "request_failed": "Сұрауды орындау мүмкін болмады.",
    },
}


class ApiError(Exception):
    def __init__(
        self, status: int, code: str, *, authenticate: bool = False, retry_after: int | None = None,
    ):
        self.status = status
        self.code = code
        self.headers = {}
        if authenticate:
            self.headers["WWW-Authenticate"] = "Bearer"
        if retry_after is not None:
            self.headers["Retry-After"] = str(retry_after)


def select_language(request: Request) -> Language:
    explicit = request.query_params.get("lang")
    if explicit in LANGUAGES:
        return explicit

    preferences = []
    for item in request.headers.get("accept-language", "").split(","):
        tag, _, weight = item.partition(";")
        code = tag.strip().lower().split("-")[0]
        if code not in LANGUAGES:
            continue
        try:
            quality = 1.0 if not weight else float(weight.strip().removeprefix("q="))
        except ValueError:
            continue
        if 0 < quality <= 1:
            preferences.append((quality, code))
    return max(preferences, key=lambda item: item[0])[1] if preferences else "ru"


async def locale(
    request: Request,
    lang: Annotated[Language | None, Query(description="Overrides Accept-Language")] = None,
) -> Language:
    return request.state.language


Locale = Annotated[Language, Depends(locale)]
