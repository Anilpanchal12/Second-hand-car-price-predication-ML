"""Normalized SQLite master database for vehicles and Indian locations.

The schema uses standard relational SQL (primary keys, foreign keys, unique
constraints, and indexes) so it can be migrated directly to PostgreSQL later
without changing API contracts or frontend code.

IMPORTANT (ML Compatibility):
Every vehicle and location table stores both a human-readable ``name`` and
the exact ``ml_value`` string expected by ``final_car_price_model.pkl``.
Database integer IDs are never sent to the ML model.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any


BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "carvaluate_master.db"

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Vehicle Master Tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_brands (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    ml_value    TEXT NOT NULL UNIQUE,
    source      TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicle_models (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id    INTEGER NOT NULL,
    name        TEXT NOT NULL,
    car_name    TEXT NOT NULL,
    ml_value    TEXT NOT NULL,
    source      TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (brand_id) REFERENCES vehicle_brands(id) ON DELETE CASCADE,
    UNIQUE (brand_id, ml_value)
);

CREATE TABLE IF NOT EXISTS vehicle_variants (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL,
    name        TEXT NOT NULL,
    ml_value    TEXT NOT NULL,
    source      TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (model_id) REFERENCES vehicle_models(id) ON DELETE CASCADE,
    UNIQUE (model_id, ml_value)
);

CREATE TABLE IF NOT EXISTS vehicle_model_years (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id    INTEGER NOT NULL,
    variant_id  INTEGER NOT NULL,
    year        INTEGER NOT NULL CHECK (year >= 1900 AND year <= 2100),
    source      TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (model_id) REFERENCES vehicle_models(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES vehicle_variants(id) ON DELETE CASCADE,
    UNIQUE (model_id, variant_id, year)
);

CREATE TABLE IF NOT EXISTS vehicle_specifications (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    model_id         INTEGER NOT NULL,
    variant_id       INTEGER NOT NULL,
    year             INTEGER NOT NULL CHECK (year >= 1900 AND year <= 2100),
    fuel_type        TEXT,
    transmission     TEXT,
    body_type        TEXT,
    engine_type      TEXT,
    engine_cc        INTEGER,
    cylinders        INTEGER,
    seating_capacity INTEGER,
    source           TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at       TEXT NOT NULL,
    FOREIGN KEY (model_id) REFERENCES vehicle_models(id) ON DELETE CASCADE,
    FOREIGN KEY (variant_id) REFERENCES vehicle_variants(id) ON DELETE CASCADE,
    UNIQUE (model_id, variant_id, year, fuel_type, transmission, body_type)
);

-- ---------------------------------------------------------------------------
-- Indian Location Master Tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS india_states (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    lgd_code    TEXT,
    name        TEXT NOT NULL,
    ml_value    TEXT NOT NULL UNIQUE,
    source      TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS india_districts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    state_id    INTEGER NOT NULL,
    lgd_code    TEXT,
    name        TEXT NOT NULL,
    source      TEXT NOT NULL DEFAULT 'LGD',
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (state_id) REFERENCES india_states(id) ON DELETE CASCADE,
    UNIQUE (state_id, name)
);

CREATE TABLE IF NOT EXISTS india_cities (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    state_id        INTEGER NOT NULL,
    district_id     INTEGER,
    name            TEXT NOT NULL,
    ml_value        TEXT NOT NULL,
    is_listed_city  INTEGER NOT NULL DEFAULT 0 CHECK (is_listed_city IN (0, 1)),
    source          TEXT NOT NULL DEFAULT 'Carprice.csv',
    updated_at      TEXT NOT NULL,
    FOREIGN KEY (state_id) REFERENCES india_states(id) ON DELETE CASCADE,
    FOREIGN KEY (district_id) REFERENCES india_districts(id) ON DELETE SET NULL,
    UNIQUE (state_id, ml_value)
);

CREATE TABLE IF NOT EXISTS india_pincodes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    pincode     TEXT NOT NULL UNIQUE,
    state_id    INTEGER NOT NULL,
    district_id INTEGER,
    source      TEXT NOT NULL DEFAULT 'IndiaPost',
    updated_at  TEXT NOT NULL,
    FOREIGN KEY (state_id) REFERENCES india_states(id) ON DELETE CASCADE,
    FOREIGN KEY (district_id) REFERENCES india_districts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS india_post_offices (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    pincode_id      INTEGER NOT NULL,
    city_id         INTEGER,
    office_name     TEXT NOT NULL,
    office_type     TEXT,
    delivery_status TEXT,
    source          TEXT NOT NULL DEFAULT 'IndiaPost',
    updated_at      TEXT NOT NULL,
    FOREIGN KEY (pincode_id) REFERENCES india_pincodes(id) ON DELETE CASCADE,
    FOREIGN KEY (city_id) REFERENCES india_cities(id) ON DELETE SET NULL,
    UNIQUE (pincode_id, office_name)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_vehicle_models_brand ON vehicle_models(brand_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_models_name ON vehicle_models(ml_value);
CREATE INDEX IF NOT EXISTS idx_vehicle_variants_model ON vehicle_variants(model_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_model_years_lookup ON vehicle_model_years(model_id, year);
CREATE INDEX IF NOT EXISTS idx_vehicle_specs_lookup ON vehicle_specifications(model_id, variant_id, year);

CREATE INDEX IF NOT EXISTS idx_india_districts_state ON india_districts(state_id);
CREATE INDEX IF NOT EXISTS idx_india_cities_state ON india_cities(state_id);
CREATE INDEX IF NOT EXISTS idx_india_cities_ml_value ON india_cities(ml_value);
CREATE INDEX IF NOT EXISTS idx_india_cities_listed ON india_cities(is_listed_city);
CREATE INDEX IF NOT EXISTS idx_india_pincodes_code ON india_pincodes(pincode);
CREATE INDEX IF NOT EXISTS idx_india_post_offices_pincode ON india_post_offices(pincode_id);
"""


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    conn = get_connection(db_path)
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()


def rows_to_dicts(rows: list[sqlite3.Row]) -> list[dict[str, Any]]:
    return [dict(row) for row in rows]
