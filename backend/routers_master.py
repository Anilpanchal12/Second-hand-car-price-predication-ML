"""FastAPI routers for the Smart Vehicle & Indian Location master database."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from database import DB_PATH, get_connection, init_db, rows_to_dicts


vehicles_router = APIRouter(prefix="/vehicles", tags=["vehicles"])
locations_router = APIRouter(prefix="/locations", tags=["locations"])


def _ensure_db() -> None:
    if not DB_PATH.exists():
        init_db(DB_PATH)


def _display_or_na(value: Any) -> Any:
    return value if value is not None else "Not available"


# ---------------------------------------------------------------------------
# Vehicle APIs
# ---------------------------------------------------------------------------
@vehicles_router.get("/brands")
def list_brands() -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT id, name, ml_value, source, updated_at "
            "FROM vehicle_brands ORDER BY name ASC"
        ).fetchall()
        return {"brands": rows_to_dicts(rows), "total": len(rows)}
    finally:
        conn.close()


@vehicles_router.get("/models")
def list_models(
    brand_id: int | None = Query(default=None, ge=1),
    search: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        clauses: list[str] = []
        params: list[Any] = []
        if brand_id is not None:
            clauses.append("m.brand_id = ?")
            params.append(brand_id)
        if search and search.strip():
            term = f"%{search.strip().lower()}%"
            clauses.append("(LOWER(m.name) LIKE ? OR LOWER(m.car_name) LIKE ? OR LOWER(b.name) LIKE ?)")
            params.extend([term, term, term])

        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = (
            "SELECT m.id, m.brand_id, b.name AS brand_name, b.ml_value AS brand_ml_value, "
            "m.name, m.car_name, m.ml_value, "
            "(SELECT MIN(y.year) FROM vehicle_model_years y WHERE y.model_id = m.id) AS min_year, "
            "(SELECT MAX(y.year) FROM vehicle_model_years y WHERE y.model_id = m.id) AS max_year "
            "FROM vehicle_models m "
            "JOIN vehicle_brands b ON b.id = m.brand_id "
            f"{where} ORDER BY b.name ASC, m.name ASC LIMIT ?"
        )
        rows = conn.execute(sql, (*params, limit)).fetchall()
        return {"models": rows_to_dicts(rows), "total": len(rows)}
    finally:
        conn.close()


@vehicles_router.get("/search")
def search_vehicles(
    q: str = Query(min_length=1, max_length=100),
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    _ensure_db()
    term = f"%{q.strip().lower()}%"
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT m.id AS model_id, m.name AS model_name, m.ml_value AS model_ml_value, "
            "m.car_name, b.id AS brand_id, b.name AS brand_name, b.ml_value AS brand_ml_value, "
            "(SELECT MIN(y.year) FROM vehicle_model_years y WHERE y.model_id = m.id) AS min_year, "
            "(SELECT MAX(y.year) FROM vehicle_model_years y WHERE y.model_id = m.id) AS max_year "
            "FROM vehicle_models m "
            "JOIN vehicle_brands b ON b.id = m.brand_id "
            "WHERE LOWER(m.name) LIKE ? OR LOWER(m.car_name) LIKE ? OR LOWER(b.name) LIKE ? "
            "ORDER BY CASE WHEN LOWER(m.ml_value) = ? THEN 0 WHEN LOWER(m.ml_value) LIKE ? THEN 1 ELSE 2 END, "
            "b.name ASC, m.name ASC "
            "LIMIT ?",
            (term, term, term, q.strip().lower(), f"{q.strip().lower()}%", limit),
        ).fetchall()
        return {"query": q.strip(), "results": rows_to_dicts(rows), "total": len(rows)}
    finally:
        conn.close()


@vehicles_router.get("/variants")
def list_variants(
    model_id: int = Query(ge=1),
    year: int | None = Query(default=None, ge=1900, le=2100),
) -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        if year is not None:
            rows = conn.execute(
                "SELECT DISTINCT v.id, v.model_id, v.name, v.ml_value, y.year "
                "FROM vehicle_variants v "
                "JOIN vehicle_model_years y ON y.variant_id = v.id AND y.model_id = v.model_id "
                "WHERE v.model_id = ? AND y.year = ? "
                "ORDER BY v.name ASC",
                (model_id, year),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT v.id, v.model_id, v.name, v.ml_value, "
                "MIN(y.year) AS min_year, MAX(y.year) AS max_year "
                "FROM vehicle_variants v "
                "LEFT JOIN vehicle_model_years y ON y.variant_id = v.id "
                "WHERE v.model_id = ? "
                "GROUP BY v.id ORDER BY v.name ASC",
                (model_id,),
            ).fetchall()
        years_rows = conn.execute(
            "SELECT DISTINCT year FROM vehicle_model_years WHERE model_id = ? ORDER BY year DESC",
            (model_id,),
        ).fetchall()
        return {
            "model_id": model_id,
            "year": year,
            "available_years": [int(r["year"]) for r in years_rows],
            "variants": rows_to_dicts(rows),
            "total": len(rows),
        }
    finally:
        conn.close()


@vehicles_router.get("/specifications")
def get_specifications(
    model_id: int = Query(ge=1),
    variant_id: int = Query(ge=1),
    year: int = Query(ge=1900, le=2100),
) -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        meta = conn.execute(
            "SELECT b.id AS brand_id, b.name AS brand_name, b.ml_value AS brand_ml_value, "
            "m.id AS model_id, m.name AS model_name, m.ml_value AS model_ml_value, m.car_name, "
            "v.id AS variant_id, v.name AS variant_name, v.ml_value AS variant_ml_value "
            "FROM vehicle_models m "
            "JOIN vehicle_brands b ON b.id = m.brand_id "
            "JOIN vehicle_variants v ON v.model_id = m.id "
            "WHERE m.id = ? AND v.id = ?",
            (model_id, variant_id),
        ).fetchone()
        if not meta:
            raise HTTPException(
                status_code=404,
                detail="No matching vehicle model and variant found in the master database.",
            )

        rows = conn.execute(
            "SELECT id, year, fuel_type, transmission, body_type, "
            "engine_type, engine_cc, cylinders, seating_capacity, source, updated_at "
            "FROM vehicle_specifications "
            "WHERE model_id = ? AND variant_id = ? AND year = ? "
            "ORDER BY id ASC",
            (model_id, variant_id, year),
        ).fetchall()

        specs = []
        for row in rows:
            item = dict(row)
            item["display"] = {
                "fuel_type": _display_or_na(item["fuel_type"]),
                "transmission": _display_or_na(item["transmission"]),
                "body_type": _display_or_na(item["body_type"]),
                "engine_type": _display_or_na(item["engine_type"]),
                "engine_cc": f"{item['engine_cc']} cc" if item["engine_cc"] is not None else "Not available",
                "cylinders": _display_or_na(item["cylinders"]),
                "seating_capacity": _display_or_na(item["seating_capacity"]),
            }
            specs.append(item)

        return {
            "vehicle": dict(meta),
            "year": year,
            "multiple_options": len(specs) > 1,
            "specifications": specs,
            "total": len(specs),
        }
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Indian Location APIs
# ---------------------------------------------------------------------------
@locations_router.get("/states")
def list_states() -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT id, lgd_code, name, ml_value, source, updated_at "
            "FROM india_states ORDER BY name ASC"
        ).fetchall()
        return {"states": rows_to_dicts(rows), "total": len(rows)}
    finally:
        conn.close()


@locations_router.get("/districts")
def list_districts(state_id: int = Query(ge=1)) -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT d.id, d.state_id, s.name AS state_name, d.lgd_code, d.name, d.source, d.updated_at "
            "FROM india_districts d "
            "JOIN india_states s ON s.id = d.state_id "
            "WHERE d.state_id = ? ORDER BY d.name ASC",
            (state_id,),
        ).fetchall()
        return {"state_id": state_id, "districts": rows_to_dicts(rows), "total": len(rows)}
    finally:
        conn.close()


@locations_router.get("/cities")
def list_cities(
    search: str | None = Query(default=None, max_length=100),
    state_id: int | None = Query(default=None, ge=1),
    listed_only: bool = Query(default=False),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        clauses: list[str] = []
        params: list[Any] = []
        if state_id is not None:
            clauses.append("c.state_id = ?")
            params.append(state_id)
        if listed_only:
            clauses.append("c.is_listed_city = 1")
        if search and search.strip():
            term = f"%{search.strip().lower()}%"
            clauses.append("(LOWER(c.name) LIKE ? OR LOWER(s.name) LIKE ?)")
            params.extend([term, term])

        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = (
            "SELECT c.id, c.name, c.ml_value, c.is_listed_city, "
            "s.id AS state_id, s.name AS state_name, s.ml_value AS state_ml_value, "
            "d.id AS district_id, d.name AS district_name, "
            "c.source, c.updated_at "
            "FROM india_cities c "
            "JOIN india_states s ON s.id = c.state_id "
            "LEFT JOIN india_districts d ON d.id = c.district_id "
            f"{where} "
            "ORDER BY c.name ASC, s.name ASC "
            "LIMIT ? OFFSET ?"
        )
        rows = conn.execute(sql, (*params, limit, offset)).fetchall()
        cities = []
        for row in rows:
            item = dict(row)
            item["district_display"] = item["district_name"] or "Not available"
            cities.append(item)

        count_row = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM india_cities c JOIN india_states s ON s.id = c.state_id {where}",
            params,
        ).fetchone()
        return {
            "cities": cities,
            "total": int(count_row["cnt"]) if count_row else len(cities),
            "limit": limit,
            "offset": offset,
        }
    finally:
        conn.close()


@locations_router.get("/pincodes")
def search_pincodes(
    search: str = Query(min_length=2, max_length=10),
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    _ensure_db()
    cleaned = search.strip()
    if not cleaned.isdigit():
        raise HTTPException(status_code=422, detail="PIN code search must contain digits only.")

    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT p.id, p.pincode, s.id AS state_id, s.name AS state_name, s.ml_value AS state_ml_value, "
            "d.id AS district_id, d.name AS district_name, p.source, p.updated_at "
            "FROM india_pincodes p "
            "JOIN india_states s ON s.id = p.state_id "
            "LEFT JOIN india_districts d ON d.id = p.district_id "
            "WHERE p.pincode LIKE ? "
            "ORDER BY p.pincode ASC LIMIT ?",
            (f"{cleaned}%", limit),
        ).fetchall()

        results = []
        for row in rows:
            item = dict(row)
            offices = conn.execute(
                "SELECT po.id, po.office_name, po.office_type, po.delivery_status, "
                "c.id AS city_id, c.name AS city_name, c.ml_value AS city_ml_value "
                "FROM india_post_offices po "
                "LEFT JOIN india_cities c ON c.id = po.city_id "
                "WHERE po.pincode_id = ? ORDER BY po.office_name ASC",
                (item["id"],),
            ).fetchall()
            item["post_offices"] = rows_to_dicts(offices)
            item["district_display"] = item["district_name"] or "Not available"
            results.append(item)

        return {
            "query": cleaned,
            "results": results,
            "total": len(results),
            "message": (
                None
                if results
                else "No PIN code records imported yet. Import India Post CSV via import_master_data.py --india-post-pincodes."
            ),
        }
    finally:
        conn.close()


@locations_router.get("/lookup")
def lookup_city(city_id: int = Query(ge=1)) -> dict[str, Any]:
    _ensure_db()
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT c.id, c.name, c.ml_value, c.is_listed_city, "
            "s.id AS state_id, s.name AS state_name, s.ml_value AS state_ml_value, s.lgd_code AS state_lgd_code, "
            "d.id AS district_id, d.name AS district_name, d.lgd_code AS district_lgd_code, "
            "c.source, c.updated_at "
            "FROM india_cities c "
            "JOIN india_states s ON s.id = c.state_id "
            "LEFT JOIN india_districts d ON d.id = c.district_id "
            "WHERE c.id = ?",
            (city_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="City record not found.")

        item = dict(row)
        item["district_display"] = item["district_name"] or "Not available"
        return {"location": item}
    finally:
        conn.close()
