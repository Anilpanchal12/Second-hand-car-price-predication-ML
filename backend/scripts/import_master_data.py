"""Import script for the CarValuate vehicle & Indian location master database.

Usage (from project root):
    backend\\venv\\Scripts\\python.exe backend\\scripts\\import_master_data.py

Optional external reference datasets (CSV or JSON):
    --vehicle-specs path/to/specs.csv
    --lgd-locations path/to/lgd_locations.csv
    --india-post-pincodes path/to/india_post_pincodes.csv

Data Integrity Rule:
    This script NEVER fabricates missing specifications (engine_type, engine_cc,
    cylinders, seating_capacity) or missing districts/PIN codes. Unavailable
    attributes are stored as NULL and returned by the API as null / "Not available".
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from database import DB_PATH, get_connection, init_db  # noqa: E402


DEFAULT_CARPRICE_CSV = BACKEND_DIR / "Carprice.csv"

BRAND_DISPLAY_NAMES: dict[str, str] = {
    "maruti": "Maruti Suzuki",
    "bmw": "BMW",
    "mg": "MG",
    "mercedes benz": "Mercedes-Benz",
    "vw": "Volkswagen",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def clean_text(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text or text.lower() in {"nan", "none", "null", "n/a"}:
        return None
    return text


def clean_int(value: Any) -> int | None:
    text = clean_text(value)
    if text is None:
        return None
    try:
        return int(float(text))
    except ValueError:
        return None


def display_brand(ml_value: str) -> str:
    return BRAND_DISPLAY_NAMES.get(ml_value.lower(), ml_value.title())


def load_tabular_file(path: Path) -> list[dict[str, Any]]:
    suffix = path.suffix.lower()
    if suffix == ".json":
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and "records" in data:
            return list(data["records"])
        if isinstance(data, list):
            return list(data)
        raise ValueError(f"Unsupported JSON format in {path}; expected a list of objects.")
    if suffix == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            return list(csv.DictReader(handle))
    raise ValueError(f"Unsupported file format: {path.suffix}. Use .csv or .json.")


def get_or_create_brand(conn, ml_value: str, source: str, timestamp: str, stats: Counter) -> int:
    key = ml_value.strip().lower()
    row = conn.execute("SELECT id FROM vehicle_brands WHERE ml_value = ?", (key,)).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO vehicle_brands (name, ml_value, source, updated_at) VALUES (?, ?, ?, ?)",
        (display_brand(key), key, source, timestamp),
    )
    stats["brands_inserted"] += 1
    return int(cur.lastrowid)


def get_or_create_model(
    conn, brand_id: int, ml_value: str, car_name: str, source: str, timestamp: str, stats: Counter
) -> int:
    key = ml_value.strip().lower()
    row = conn.execute(
        "SELECT id FROM vehicle_models WHERE brand_id = ? AND ml_value = ?",
        (brand_id, key),
    ).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO vehicle_models (brand_id, name, car_name, ml_value, source, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (brand_id, key.title(), car_name.strip().lower(), key, source, timestamp),
    )
    stats["models_inserted"] += 1
    return int(cur.lastrowid)


def get_or_create_variant(
    conn, model_id: int, ml_value: str, source: str, timestamp: str, stats: Counter
) -> int:
    key = ml_value.strip().lower()
    row = conn.execute(
        "SELECT id FROM vehicle_variants WHERE model_id = ? AND ml_value = ?",
        (model_id, key),
    ).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO vehicle_variants (model_id, name, ml_value, source, updated_at) VALUES (?, ?, ?, ?, ?)",
        (model_id, key.upper(), key, source, timestamp),
    )
    stats["variants_inserted"] += 1
    return int(cur.lastrowid)


def get_or_create_state(
    conn, name: str, source: str, timestamp: str, stats: Counter, lgd_code: str | None = None
) -> int:
    key = name.strip().lower()
    row = conn.execute("SELECT id, lgd_code FROM india_states WHERE ml_value = ?", (key,)).fetchone()
    if row:
        if lgd_code and not row["lgd_code"]:
            conn.execute(
                "UPDATE india_states SET lgd_code = ?, source = ?, updated_at = ? WHERE id = ?",
                (lgd_code, source, timestamp, row["id"]),
            )
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO india_states (lgd_code, name, ml_value, source, updated_at) VALUES (?, ?, ?, ?, ?)",
        (lgd_code, key.title(), key, source, timestamp),
    )
    stats["states_inserted"] += 1
    return int(cur.lastrowid)


def get_or_create_district(
    conn, state_id: int, name: str, source: str, timestamp: str, stats: Counter, lgd_code: str | None = None
) -> int:
    display = name.strip().title()
    row = conn.execute(
        "SELECT id, lgd_code FROM india_districts WHERE state_id = ? AND LOWER(name) = LOWER(?)",
        (state_id, display),
    ).fetchone()
    if row:
        if lgd_code and not row["lgd_code"]:
            conn.execute(
                "UPDATE india_districts SET lgd_code = ?, source = ?, updated_at = ? WHERE id = ?",
                (lgd_code, source, timestamp, row["id"]),
            )
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO india_districts (state_id, lgd_code, name, source, updated_at) VALUES (?, ?, ?, ?, ?)",
        (state_id, lgd_code, display, source, timestamp),
    )
    stats["districts_inserted"] += 1
    return int(cur.lastrowid)


def get_or_create_city(
    conn,
    state_id: int,
    name: str,
    source: str,
    timestamp: str,
    stats: Counter,
    district_id: int | None = None,
    is_listed_city: int = 0,
) -> int:
    key = name.strip().lower()
    row = conn.execute(
        "SELECT id, district_id, is_listed_city FROM india_cities WHERE state_id = ? AND ml_value = ?",
        (state_id, key),
    ).fetchone()
    if row:
        new_district = row["district_id"] or district_id
        new_listed = 1 if (row["is_listed_city"] or is_listed_city) else 0
        if new_district != row["district_id"] or new_listed != row["is_listed_city"]:
            conn.execute(
                "UPDATE india_cities SET district_id = ?, is_listed_city = ?, updated_at = ? WHERE id = ?",
                (new_district, new_listed, timestamp, row["id"]),
            )
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO india_cities (state_id, district_id, name, ml_value, is_listed_city, source, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (state_id, district_id, key.title(), key, is_listed_city, source, timestamp),
    )
    stats["cities_inserted"] += 1
    return int(cur.lastrowid)


def import_carprice_csv(conn, csv_path: Path) -> Counter:
    """Import verified vehicle and location records from Carprice.csv."""
    stats = Counter()
    timestamp = now_iso()
    source = csv_path.name
    rows = load_tabular_file(csv_path)

    # First pass: collect valid listed city names so matching cities are flagged.
    listed_cities = {
        c.lower() for c in (clean_text(r.get("city")) for r in rows) if c is not None
    }

    for row in rows:
        make = clean_text(row.get("make"))
        model = clean_text(row.get("model"))
        car_name = clean_text(row.get("car_name")) or (f"{make} {model}" if make and model else None)
        variant = clean_text(row.get("variant"))
        year = clean_int(row.get("yr_mfr"))

        if not (make and model and car_name and variant and year and 1900 <= year <= 2100):
            stats["invalid_rows"] += 1
            continue

        brand_id = get_or_create_brand(conn, make, source, timestamp, stats)
        model_id = get_or_create_model(conn, brand_id, model, car_name, source, timestamp, stats)
        variant_id = get_or_create_variant(conn, model_id, variant, source, timestamp, stats)

        cur_yr = conn.execute(
            "INSERT OR IGNORE INTO vehicle_model_years (model_id, variant_id, year, source, updated_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (model_id, variant_id, year, source, timestamp),
        )
        if cur_yr.rowcount:
            stats["model_years_inserted"] += 1

        fuel_type = (clean_text(row.get("fuel_type")) or "").lower() or None
        transmission = (clean_text(row.get("transmission")) or "").lower() or None
        body_type = (clean_text(row.get("body_type")) or "").lower() or None

        # Only store observed specs; technical fields absent from Carprice.csv stay NULL.
        cur_spec = conn.execute(
            "INSERT OR IGNORE INTO vehicle_specifications "
            "(model_id, variant_id, year, fuel_type, transmission, body_type, "
            " engine_type, engine_cc, cylinders, seating_capacity, source, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)",
            (model_id, variant_id, year, fuel_type, transmission, body_type, source, timestamp),
        )
        if cur_spec.rowcount:
            stats["specs_inserted"] += 1
        else:
            stats["specs_skipped_duplicate"] += 1

        reg_city = clean_text(row.get("registered_city"))
        reg_state = clean_text(row.get("registered_state"))
        if reg_city and reg_state:
            state_id = get_or_create_state(conn, reg_state, source, timestamp, stats)
            is_listed = 1 if reg_city.lower() in listed_cities else 0
            get_or_create_city(conn, state_id, reg_city, source, timestamp, stats, is_listed_city=is_listed)

    # Ensure every listed city exists (link to its state if already known).
    for listed in sorted(listed_cities):
        existing = conn.execute(
            "SELECT id FROM india_cities WHERE ml_value = ?", (listed,)
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE india_cities SET is_listed_city = 1 WHERE ml_value = ?", (listed,)
            )
        else:
            stats["listed_cities_without_state"] += 1

    conn.commit()
    return stats


def import_vehicle_specs(conn, path: Path) -> Counter:
    """Import enriched technical specs from an external CSV/JSON file.

    Expected columns:
        make, model, variant, year, fuel_type, transmission, body_type,
        engine_type, engine_cc, cylinders, seating_capacity
    """
    stats = Counter()
    timestamp = now_iso()
    source = path.name
    for row in load_tabular_file(path):
        make = clean_text(row.get("make"))
        model = clean_text(row.get("model"))
        variant = clean_text(row.get("variant"))
        year = clean_int(row.get("year") or row.get("yr_mfr"))
        if not (make and model and variant and year and 1900 <= year <= 2100):
            stats["invalid_rows"] += 1
            continue

        car_name = clean_text(row.get("car_name")) or f"{make} {model}"
        brand_id = get_or_create_brand(conn, make, source, timestamp, stats)
        model_id = get_or_create_model(conn, brand_id, model, car_name, source, timestamp, stats)
        variant_id = get_or_create_variant(conn, model_id, variant, source, timestamp, stats)

        conn.execute(
            "INSERT OR IGNORE INTO vehicle_model_years (model_id, variant_id, year, source, updated_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (model_id, variant_id, year, source, timestamp),
        )

        fuel_type = (clean_text(row.get("fuel_type")) or "").lower() or None
        transmission = (clean_text(row.get("transmission")) or "").lower() or None
        body_type = (clean_text(row.get("body_type")) or "").lower() or None
        engine_type = clean_text(row.get("engine_type"))
        engine_cc = clean_int(row.get("engine_cc"))
        cylinders = clean_int(row.get("cylinders"))
        seating = clean_int(row.get("seating_capacity"))

        existing = conn.execute(
            "SELECT id FROM vehicle_specifications "
            "WHERE model_id = ? AND variant_id = ? AND year = ? "
            "AND COALESCE(fuel_type, '') = COALESCE(?, '') "
            "AND COALESCE(transmission, '') = COALESCE(?, '') "
            "AND COALESCE(body_type, '') = COALESCE(?, '')",
            (model_id, variant_id, year, fuel_type, transmission, body_type),
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE vehicle_specifications SET "
                "engine_type = COALESCE(?, engine_type), "
                "engine_cc = COALESCE(?, engine_cc), "
                "cylinders = COALESCE(?, cylinders), "
                "seating_capacity = COALESCE(?, seating_capacity), "
                "source = ?, updated_at = ? WHERE id = ?",
                (engine_type, engine_cc, cylinders, seating, source, timestamp, existing["id"]),
            )
            stats["specs_updated"] += 1
        else:
            conn.execute(
                "INSERT INTO vehicle_specifications "
                "(model_id, variant_id, year, fuel_type, transmission, body_type, "
                " engine_type, engine_cc, cylinders, seating_capacity, source, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    model_id, variant_id, year, fuel_type, transmission, body_type,
                    engine_type, engine_cc, cylinders, seating, source, timestamp,
                ),
            )
            stats["specs_inserted"] += 1
    conn.commit()
    return stats


def import_lgd_locations(conn, path: Path) -> Counter:
    """Import LGD state / district / city hierarchy from CSV/JSON.

    Expected columns:
        state_name, state_lgd_code (opt), district_name, district_lgd_code (opt),
        city_name (opt), is_listed_city (opt)
    """
    stats = Counter()
    timestamp = now_iso()
    source = path.name
    for row in load_tabular_file(path):
        state_name = clean_text(row.get("state_name") or row.get("state"))
        district_name = clean_text(row.get("district_name") or row.get("district"))
        city_name = clean_text(row.get("city_name") or row.get("city"))
        if not state_name:
            stats["invalid_rows"] += 1
            continue

        state_id = get_or_create_state(
            conn, state_name, source, timestamp, stats, lgd_code=clean_text(row.get("state_lgd_code"))
        )
        district_id = None
        if district_name:
            district_id = get_or_create_district(
                conn,
                state_id,
                district_name,
                source,
                timestamp,
                stats,
                lgd_code=clean_text(row.get("district_lgd_code")),
            )
        if city_name:
            listed_flag = 1 if str(row.get("is_listed_city", "0")).strip().lower() in {"1", "true", "yes"} else 0
            get_or_create_city(
                conn, state_id, city_name, source, timestamp, stats,
                district_id=district_id, is_listed_city=listed_flag,
            )
    conn.commit()
    return stats


def import_india_post_pincodes(conn, path: Path) -> Counter:
    """Import India Post PIN code & post office mapping from CSV/JSON.

    Expected columns:
        pincode, office_name, office_type (opt), delivery_status (opt),
        district, state, city (opt)
    """
    stats = Counter()
    timestamp = now_iso()
    source = path.name
    for row in load_tabular_file(path):
        pincode = clean_text(row.get("pincode"))
        office_name = clean_text(row.get("office_name") or row.get("officename"))
        state_name = clean_text(row.get("state") or row.get("statename"))
        district_name = clean_text(row.get("district") or row.get("districtname"))
        city_name = clean_text(row.get("city") or row.get("taluk") or row.get("regionname"))

        if not (pincode and len(pincode) == 6 and pincode.isdigit() and state_name and office_name):
            stats["invalid_rows"] += 1
            continue

        state_id = get_or_create_state(conn, state_name, source, timestamp, stats)
        district_id = (
            get_or_create_district(conn, state_id, district_name, source, timestamp, stats)
            if district_name
            else None
        )

        pin_row = conn.execute("SELECT id FROM india_pincodes WHERE pincode = ?", (pincode,)).fetchone()
        if pin_row:
            pincode_id = int(pin_row["id"])
        else:
            cur = conn.execute(
                "INSERT INTO india_pincodes (pincode, state_id, district_id, source, updated_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (pincode, state_id, district_id, source, timestamp),
            )
            pincode_id = int(cur.lastrowid)
            stats["pincodes_inserted"] += 1

        city_id = None
        if city_name:
            city_row = conn.execute(
                "SELECT id FROM india_cities WHERE state_id = ? AND ml_value = ?",
                (state_id, city_name.lower()),
            ).fetchone()
            if city_row:
                city_id = int(city_row["id"])

        cur_po = conn.execute(
            "INSERT OR IGNORE INTO india_post_offices "
            "(pincode_id, city_id, office_name, office_type, delivery_status, source, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                pincode_id,
                city_id,
                office_name,
                clean_text(row.get("office_type") or row.get("officetype")),
                clean_text(row.get("delivery_status") or row.get("delivery")),
                source,
                timestamp,
            ),
        )
        if cur_po.rowcount:
            stats["post_offices_inserted"] += 1
        else:
            stats["post_offices_skipped_duplicate"] += 1

    conn.commit()
    return stats


def main() -> None:
    parser = argparse.ArgumentParser(description="Import vehicle and Indian location master data.")
    parser.add_argument("--db", type=Path, default=DB_PATH, help="Target SQLite database path.")
    parser.add_argument("--carprice", type=Path, default=DEFAULT_CARPRICE_CSV, help="Path to Carprice.csv.")
    parser.add_argument("--vehicle-specs", type=Path, default=None, help="Optional enriched specs CSV/JSON.")
    parser.add_argument("--lgd-locations", type=Path, default=None, help="Optional LGD locations CSV/JSON.")
    parser.add_argument("--india-post-pincodes", type=Path, default=None, help="Optional India Post PIN CSV/JSON.")
    args = parser.parse_args()

    init_db(args.db)
    conn = get_connection(args.db)
    try:
        print(f"Database initialized at: {args.db}")
        if args.carprice and args.carprice.exists():
            print("Carprice.csv import summary:", dict(import_carprice_csv(conn, args.carprice)))
        if args.vehicle_specs:
            print("Vehicle specs import summary:", dict(import_vehicle_specs(conn, args.vehicle_specs)))
        if args.lgd_locations:
            print("LGD locations import summary:", dict(import_lgd_locations(conn, args.lgd_locations)))
        if args.india_post_pincodes:
            print("India Post PIN import summary:", dict(import_india_post_pincodes(conn, args.india_post_pincodes)))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
