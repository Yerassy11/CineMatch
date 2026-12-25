import argparse
from getpass import getpass
from pathlib import Path

from psycopg.errors import UniqueViolation
from pydantic import ValidationError

from .catalog_clips import import_catalog_clips
from .core.security import password_hash
from .db.connection import connect, initialize
from .import_movies import DEFAULT_ARTIFACT, import_model_catalog
from .models.accounts import Register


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
    parser = argparse.ArgumentParser(description="Manage the CineMatch database.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("seed", help="Import the bundled catalog videos and their posters")
    commands.add_parser("seed-clips", help="Import the local catalog clips and their available posters")
    catalog = commands.add_parser("import-movies", help="Import the 5,000 films in the model catalog")
    catalog.add_argument("--artifact", type=Path, default=DEFAULT_ARTIFACT, help="Path to a trusted local model artifact")
    admin = commands.add_parser("create-admin", help="Create an administrator account")
    admin.add_argument("email")
    admin.add_argument("--name", default="Administrator")
    args = parser.parse_args()

    initialize()
    if args.command in {"seed", "seed-clips"}:
        import_catalog_clips()
    elif args.command == "import-movies":
        import_model_catalog(args.artifact)
    else:
        create_admin(args.email, args.name)


if __name__ == "__main__":
    main()
