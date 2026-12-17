from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

engine = create_engine("sqlite:///" + str(Path(__file__).with_name("registros.sqlite3")))


def session():
    with Session(engine) as connection:
        yield connection
