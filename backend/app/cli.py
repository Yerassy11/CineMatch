import argparse
from getpass import getpass

from psycopg import Connection
from psycopg.errors import UniqueViolation
from psycopg.rows import DictRow
from pydantic import ValidationError

from .catalog_clips import import_catalog_clips
from .core.media import find_media
from .core.security import password_hash
from .db.connection import connect, initialize
from .models.accounts import Register


DEMO_CATALOG = (
    (
        "Space", "Космос", "Orbital Signal", "Орбитальный сигнал",
        "A pulse of blue light crosses the display of an orbital station.",
        "Импульс синего света проходит по экрану орбитальной станции.",
        2026, "Space station signal", "Сигнал из космоса", "orbital_signal.mp4", 8,
        "Ғарыш", "Орбиталық сигнал",
        "Көк жарық импульсі орбиталық станцияның экранын кесіп өтеді.", "Ғарыштан келген сигнал",
    ),
    (
        "Mystery", "Детектив", "The Last Frequency", "Последняя частота",
        "A night broadcast leaves a faint trace on the receiver.",
        "Ночная передача оставляет слабый след на экране приёмника.",
        2025, "Receiver trace", "След сигнала", "last_frequency.mp4", 9,
        "Детектив", "Соңғы жиілік",
        "Түнгі хабар қабылдағыш экранында көмескі із қалдырады.", "Сигнал ізі",
    ),
    (
        "Adventure", "Приключения", "Beyond the Dunes", "За дюнами",
        "A moving pattern of amber light evokes the desert at sunset.",
        "Движущиеся узоры янтарного света напоминают пустыню на закате.",
        2024, "Dunes at sunset", "Дюны на закате", "beyond_dunes.mp4", 10,
        "Шытырман оқиға", "Шағылдардың ар жағында",
        "Жылжыған сарғыш жарық өрнектері күн батқандағы шөлді елестетеді.", "Күн батқандағы шағылдар",
    ),
)


def translate_demo(db: Connection[DictRow]) -> None:
    for entry in DEMO_CATALOG:
        (
            genre_en, genre_ru, title_en, title_ru, _, _, year, clip_en, clip_ru,
            filename, _, genre_kk, title_kk, description_kk, clip_kk,
        ) = entry
        db.execute(
            "UPDATE genres SET name_kk = %s WHERE name_en = %s AND name_ru = %s AND name_kk IS NULL",
            (genre_kk, genre_en, genre_ru),
        )
        db.execute(
            """UPDATE movies AS movie
            SET title_kk = COALESCE(movie.title_kk, %s), description_kk = COALESCE(movie.description_kk, %s)
            WHERE movie.title_en = %s AND movie.title_ru = %s AND movie.release_year = %s
              AND EXISTS (SELECT 1 FROM clips WHERE movie_id = movie.id AND filename = %s)
              AND (movie.title_kk IS NULL OR movie.description_kk IS NULL)""",
            (title_kk, description_kk, title_en, title_ru, year, filename),
        )
        db.execute(
            "UPDATE clips SET title_kk = %s WHERE filename = %s AND title_en = %s AND title_ru = %s AND title_kk IS NULL",
            (clip_kk, filename, clip_en, clip_ru),
        )


def seed() -> None:
    with connect() as db:
        marker = db.execute(
            "INSERT INTO seed_runs (name) VALUES ('demo-v1') ON CONFLICT DO NOTHING RETURNING name",
        ).fetchone()
        if marker is None:
            translate_demo(db)
            print("The demo catalog is already installed. Missing Kazakh translations have been filled in.")
            return
        for entry in DEMO_CATALOG:
            (
                genre_en, genre_ru, title_en, title_ru, description_en, description_ru,
                year, clip_en, clip_ru, filename, duration, *_,
            ) = entry
            find_media(filename)
            genre = db.execute(
                "SELECT id FROM genres WHERE name_en = %s AND name_ru = %s", (genre_en, genre_ru),
            ).fetchone()
            genre_id = genre["id"] if genre else db.execute(
                "INSERT INTO genres (name_en, name_ru) VALUES (%s, %s) RETURNING id", (genre_en, genre_ru),
            ).fetchone()["id"]
            movie_id = db.execute(
                """INSERT INTO movies (title_en, title_ru, description_en, description_ru, release_year, genre_id)
                VALUES (%s, %s, %s, %s, %s, %s) RETURNING id""",
                (title_en, title_ru, description_en, description_ru, year, genre_id),
            ).fetchone()["id"]
            db.execute(
                """INSERT INTO clips (movie_id, title_en, title_ru, filename, duration_seconds)
                VALUES (%s, %s, %s, %s, %s)""",
                (movie_id, clip_en, clip_ru, filename, duration),
            )
        translate_demo(db)
    print("The demo catalog is ready.")


def create_admin(email: str, display_name: str) -> None:
    password = getpass("Administrator password (10–128 characters): ")
    if password != getpass("Confirm password: "):
        raise SystemExit("Passwords do not match.")
    try:
        data = Register(email=email, password=password, display_name=display_name)
    except ValidationError as error:
        fields = ", ".join(str(issue["loc"][0]) for issue in error.errors())
        raise SystemExit(f"Invalid fields: {fields}") from None
    try:
        with connect() as db:
            db.execute(
                """INSERT INTO users (email, password_hash, display_name, language, role)
                VALUES (%s, %s, %s, %s, 'admin')""",
                (data.email.casefold(), password_hash.hash(data.password), data.display_name, data.language),
            )
    except UniqueViolation:
        raise SystemExit("This email is already registered. Use a separate administrator email.") from None
    print("Administrator account created.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Manage the KinoLog database.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("seed", help="Load the bundled demo catalog")
    commands.add_parser("seed-clips", help="Import the local catalog clips and their available posters")
    admin = commands.add_parser("create-admin", help="Create an administrator account")
    admin.add_argument("email")
    admin.add_argument("--name", default="Administrator")
    args = parser.parse_args()

    initialize()
    if args.command == "seed":
        seed()
    elif args.command == "seed-clips":
        import_catalog_clips()
    else:
        create_admin(args.email, args.name)


if __name__ == "__main__":
    main()
