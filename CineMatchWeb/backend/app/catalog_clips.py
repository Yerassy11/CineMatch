from dataclasses import dataclass, replace

from .catalog_titles import ANIMATION, CRIME, DRAMA, SCI_FI, TITLES, CatalogTitle
from .core.localization import ApiError
from .core.media import find_media, find_poster
from .db.connection import connect


@dataclass(frozen=True, kw_only=True)
class CatalogClip(CatalogTitle):
    clip_titles: tuple[str, str, str]
    filename: str
    duration_seconds: int
    previous_filename: str | None = None
    is_trailer: bool = False
    season_number: int | None = None
    episode_number: int | None = None


ANIMATION_CLIPS = (
    CatalogClip(
        titles=("Big Buck Bunny", "Большой Бак Банни", "Үлкен Бак Банни"),
        descriptions=(
            "A gentle rabbit stands up to three forest bullies.",
            "Добродушный кролик даёт отпор троим лесным задирам.",
            "Ақкөңіл қоян ормандағы үш бұзақыға қарсы тұрады.",
        ),
        year=2008,
        clip_titles=("Excerpt", "Фрагмент", "Үзінді"),
        filename="big-buck-bunny-15s.mp4",
        duration_seconds=15,
        poster_filename="big_buck.webp",
        creator="Sacha Goedegebure",
        premium_only=True,
    ),
    CatalogClip(
        titles=("Sintel", "Синтел", "Синтел"),
        descriptions=(
            "A young wanderer sets out to find the dragon she befriended.",
            "Юная странница отправляется на поиски дракона, с которым подружилась.",
            "Жас жиһанкез өзі достасқан айдаһарды іздеуге аттанады.",
        ),
        year=2010,
        clip_titles=("Trailer excerpt", "Фрагмент трейлера", "Трейлер үзіндісі"),
        filename="sintel-trailer-15s.mp4",
        duration_seconds=15,
        poster_filename="proj-sintel.jpg",
        creator="Colin Levy",
        premium_only=True,
    ),
)

ROYAL_DRAMA_CLIP = CatalogClip(
    titles=("Mary Queen of Scots", "Две королевы", "Екі патшайым"),
    descriptions=(
        "Mary Stuart returns to Scotland and challenges Elizabeth I's claim to the English throne.",
        "Мария Стюарт возвращается в Шотландию и оспаривает право Елизаветы I на английский престол.",
        "Мария Стюарт Шотландияға оралып, І Елизаветаның ағылшын тағына құқығына қарсы шығады.",
    ),
    year=2018,
    clip_titles=("Themed video: Ballroom dance", "Тематическое видео: бальный танец", "Тақырыптық бейне: бал биі"),
    filename="ballroom-waltz.mp4",
    duration_seconds=63,
    poster_filename="two_queens.jpg",
    creator="Josie Rourke",
    previous_filename="6719117-uhd_4096_2160_25fps.mp4",
)

GOOD_WILL_HUNTING = CatalogClip(
    titles=("Good Will Hunting", "Умница Уилл Хантинг", "Ақылды Уилл Хантинг"),
    descriptions=(
        "A young Boston janitor with a gift for mathematics begins to confront his past with the help of a therapist.",
        "Молодой уборщик из Бостона с талантом к математике начинает разбираться со своим прошлым с помощью психотерапевта.",
        "Математикаға дарынды бостондық жас еден жуушы психотерапевттің көмегімен өткен өмірін түсіне бастайды.",
    ),
    year=1997,
    clip_titles=("Full film", "Фильм целиком", "Толық фильм"),
    filename="Умница_Уилл_Хантинг.mp4",
    duration_seconds=7593,
    poster_filename="will_hunting.webp",
    creator="Gus Van Sant",
)

INTERSTELLAR = CatalogClip(
    titles=("Interstellar", "Интерстеллар", "Интерстеллар"),
    descriptions=(
        "A former pilot leads a voyage beyond the solar system to find a new home for humanity.",
        "Бывший пилот отправляется за пределы Солнечной системы на поиски нового дома для человечества.",
        "Бұрынғы ұшқыш адамзатқа жаңа мекен іздеп, Күн жүйесінен тыс сапарға шығады.",
    ),
    year=2014,
    clip_titles=("Trailer", "Трейлер", "Трейлер"),
    filename="interstellar.mp4",
    duration_seconds=147,
    poster_filename="interstellar.webp",
    creator="Christopher Nolan",
    premium_only=True,
    is_trailer=True,
)

OPPENHEIMER = CatalogClip(
    titles=("Oppenheimer", "Оппенгеймер", "Оппенгеймер"),
    descriptions=(
        "Physicist J. Robert Oppenheimer leads a secret wartime project that changes his life and the world.",
        "Физик Роберт Оппенгеймер руководит секретным военным проектом, который меняет его жизнь и мир.",
        "Физик Роберт Оппенгеймер өз өмірі мен әлемді өзгертетін құпия әскери жобаны басқарады.",
    ),
    year=2023,
    clip_titles=("Trailer", "Трейлер", "Трейлер"),
    filename="openheimer.mp4",
    duration_seconds=187,
    poster_filename="opengeimer.jpeg",
    creator="Christopher Nolan",
    premium_only=True,
    is_trailer=True,
)


DEXTER_PILOT = CatalogClip(
    titles=("Dexter", "Декстер", "Декстер"),
    descriptions=(
        "A Miami police blood-spatter analyst leads a secret double life.",
        "Эксперт полиции Майами по следам крови ведёт тайную двойную жизнь.",
        "Майами полициясының қан іздері бойынша сарапшысы жасырын қос өмір сүреді.",
    ),
    year=2006,
    poster_filename="dexter.jpg",
    creator="James Manos Jr.",
    kind="series",
    clip_titles=("Dexter", "Декстер", "Декстер"),
    filename="dexter-1ep.mp4",
    duration_seconds=3193,
    season_number=1,
    episode_number=1,
)

DEXTER_SECOND_EPISODE = replace(
    DEXTER_PILOT,
    clip_titles=("Crocodile", "Крокодил", "Қолтырауын"),
    filename="dexter-2ep.mp4",
    duration_seconds=3289,
    episode_number=2,
)


def available_poster(filename: str) -> str | None:
    try:
        find_poster(filename)
    except ApiError:
        return None
    return filename


def import_catalog_clips() -> None:
    entries = [(entry, ANIMATION) for entry in ANIMATION_CLIPS]
    entries.append((ROYAL_DRAMA_CLIP, DRAMA))
    for entry, _ in entries:
        try:
            find_media(entry.filename)
        except ApiError:
            raise SystemExit(f"Missing media file: {entry.filename}") from None
    local_entries = (
        (GOOD_WILL_HUNTING, DRAMA),
        (INTERSTELLAR, SCI_FI),
        (OPPENHEIMER, DRAMA),
        (DEXTER_PILOT, CRIME),
        (DEXTER_SECOND_EPISODE, CRIME),
    )
    for entry, genre_names in local_entries:
        try:
            find_media(entry.filename)
        except ApiError:
            if entry in (INTERSTELLAR, OPPENHEIMER):
                entries.append((CatalogTitle(entry.titles, entry.descriptions, entry.year,
                                             entry.poster_filename, entry.creator,
                                             premium_only=entry.premium_only), genre_names))
            continue
        entries.append((entry, genre_names))

    entries.extend(TITLES)
    with connect() as db:
        # Concurrent imports must agree on the movie and clip IDs.
        db.execute("SELECT pg_advisory_xact_lock(2026122001)")
        for entry, (genre_en, genre_ru, genre_kk) in entries:
            genre = db.execute(
                """SELECT id FROM genres
                WHERE lower(name_en) = lower(%s) OR lower(name_ru) = lower(%s)
                   OR lower(name_kk) = lower(%s)
                ORDER BY (lower(name_en) = lower(%s)) DESC, id LIMIT 1""",
                (genre_en, genre_ru, genre_kk, genre_en),
            ).fetchone()
            if genre is None:
                genre = db.execute(
                    """INSERT INTO genres (name_en, name_ru, name_kk)
                    VALUES (%s, %s, %s) RETURNING id""",
                    (genre_en, genre_ru, genre_kk),
                ).fetchone()
            poster = available_poster(entry.poster_filename)
            movie = db.execute(
                """SELECT id FROM movies
                WHERE kind = %s AND release_year = %s AND lower(title_en) = lower(%s)
                ORDER BY id LIMIT 1""",
                (entry.kind, entry.year, entry.titles[0]),
            ).fetchone()
            if movie is None:
                movie = db.execute(
                    """INSERT INTO movies (
                        title_en, title_ru, title_kk, description_en, description_ru, description_kk,
                        release_year, genre_id, poster_filename, creator, kind, premium_only
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                    (*entry.titles, *entry.descriptions, entry.year, genre["id"], poster, entry.creator, entry.kind,
                     entry.premium_only),
                ).fetchone()
            elif poster:
                db.execute(
                    "UPDATE movies SET poster_filename = %s WHERE id = %s AND poster_filename IS NULL",
                    (poster, movie["id"]),
                )
            if not isinstance(entry, CatalogClip):
                continue
            if entry.previous_filename:
                db.execute(
                    """UPDATE clips AS old SET filename = %s
                    WHERE old.movie_id = %s AND old.filename = %s
                      AND NOT EXISTS (
                          SELECT 1 FROM clips WHERE movie_id = old.movie_id AND filename = %s
                      )""",
                    (entry.filename, movie["id"], entry.previous_filename, entry.filename),
                )
            db.execute(
                """INSERT INTO clips (
                    movie_id, title_en, title_ru, title_kk, filename, duration_seconds, is_trailer,
                    season_number, episode_number
                )
                SELECT %s, %s, %s, %s, %s, %s, %s, %s, %s
                WHERE NOT EXISTS (SELECT 1 FROM clips WHERE movie_id = %s AND filename = %s)""",
                (movie["id"], *entry.clip_titles, entry.filename, entry.duration_seconds, entry.is_trailer,
                 entry.season_number, entry.episode_number, movie["id"], entry.filename),
            )
            if entry.episode_number is not None:
                db.execute(
                    """UPDATE clips
                    SET season_number = COALESCE(season_number, %s), episode_number = COALESCE(episode_number, %s)
                    WHERE movie_id = %s AND filename = %s AND (season_number IS NULL OR episode_number IS NULL)""",
                    (entry.season_number, entry.episode_number, movie["id"], entry.filename),
                )

        for entry, filename in (
            (ANIMATION_CLIPS[0], "big-buck-bunny-backdrop.webp"),
            (ANIMATION_CLIPS[1], "sintel-backdrop.webp"),
            (ROYAL_DRAMA_CLIP, "mary-queen-of-scots-backdrop.webp"),
            (INTERSTELLAR, "interstellar-backdrop.webp"),
            (INTERSTELLAR, "interstellar-poster.jpg"),
            (GOOD_WILL_HUNTING, "will-hunting-backdrop.webp"),
        ):
            backdrop = available_poster(filename)
            if backdrop:
                db.execute(
                    """UPDATE movies SET backdrop_filename = %s
                    WHERE kind = 'movie' AND release_year = %s AND lower(title_en) = lower(%s)
                      AND backdrop_filename IS NULL""",
                    (backdrop, entry.year, entry.titles[0]),
                )

    print("Catalog titles imported: " + ", ".join(entry.titles[0] for entry, _ in entries))
