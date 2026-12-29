# Vehicle & Indian Location Master Database

## Architecture Overview
CarValuate uses a normalized relational master database stored locally in SQLite (`backend/carvaluate_master.db`, ignored by `.gitignore`) via Python's built-in `sqlite3`. The schema uses standard SQL primary keys, foreign keys, unique constraints, and indexes so it can be migrated to **PostgreSQL** later without changing API routes or React components.

## Table Relationships

### Vehicle Tables
- `vehicle_brands` (`id`, `name`, `ml_value` UNIQUE, `source`, `updated_at`)
- `vehicle_models` (`id`, `brand_id` FK → `vehicle_brands`, `name`, `car_name`, `ml_value`, UNIQUE `(brand_id, ml_value)`)
- `vehicle_variants` (`id`, `model_id` FK → `vehicle_models`, `name`, `ml_value`, UNIQUE `(model_id, ml_value)`)
- `vehicle_model_years` (`id`, `model_id` FK, `variant_id` FK, `year`, UNIQUE `(model_id, variant_id, year)`) — enforces year-specific variant compatibility
- `vehicle_specifications` (`id`, `model_id` FK, `variant_id` FK, `year`, `fuel_type`, `transmission`, `body_type`, `engine_type` NULL, `engine_cc` NULL, `cylinders` NULL, `seating_capacity` NULL, `source`, `updated_at`)

### Indian Location Tables
- `india_states` (`id`, `lgd_code` NULL, `name`, `ml_value` UNIQUE, `source`, `updated_at`)
- `india_districts` (`id`, `state_id` FK → `india_states`, `lgd_code` NULL, `name`, UNIQUE `(state_id, name)`)
- `india_cities` (`id`, `state_id` FK, `district_id` FK NULL, `name`, `ml_value`, `is_listed_city`, UNIQUE `(state_id, ml_value)`) — supports duplicate city names across states
- `india_pincodes` (`id`, `pincode` UNIQUE, `state_id` FK, `district_id` FK NULL, `source`, `updated_at`)
- `india_post_offices` (`id`, `pincode_id` FK, `city_id` FK NULL, `office_name`, `office_type`, `delivery_status`, UNIQUE `(pincode_id, office_name)`)

## Data Sources & Import Instructions
1. **Default seed (`backend/Carprice.csv`, verified):**
   ```powershell
   backend\venv\Scripts\python.exe backend\scripts\import_master_data.py
   ```
   Imported summary:
   - `27` brands, `185` models, `1,095` variants, `2,317` model-year rows, `2,696` unique spec combos (`4,704` duplicates skipped)
   - `16` states, `244` `(city, state)` pairs (including both `chandigarh` records)

2. **Optional external enrichment (CSV or JSON):**
   ```powershell
   backend\venv\Scripts\python.exe backend\scripts\import_master_data.py `
     --vehicle-specs path\to\specs.csv `
     --lgd-locations path\to\lgd_locations.csv `
     --india-post-pincodes path\to\india_post_pincodes.csv
   ```
   - Never fabricates missing values; unavailable specs remain `NULL` and display as `"Not available"`.

## API Documentation

### Vehicle APIs (`backend/routers_master.py`)
- `GET /vehicles/brands` — All vehicle brands sorted alphabetically.
- `GET /vehicles/models?brand_id=&search=&limit=` — Filter models by brand or search text.
- `GET /vehicles/search?q=swift&limit=20` — Ranked autocomplete search returning brand, model, and valid year range.
- `GET /vehicles/variants?model_id=&year=` — Year-compatible variants plus `available_years[]`.
- `GET /vehicles/specifications?model_id=&variant_id=&year=` — Matching spec records (supports multiple options when ambiguous) with `"Not available"` display formatting for NULL fields.

### Location APIs (`backend/routers_master.py`)
- `GET /locations/states` — All Indian states/UTs in the database.
- `GET /locations/districts?state_id=` — Districts for a state (populated after LGD import).
- `GET /locations/cities?search=&state_id=&listed_only=&limit=&offset=` — Paginated city search returning `state_name` and `district_display` to disambiguate duplicate names.
- `GET /locations/pincodes?search=&limit=` — Digit-prefix PIN code lookup returning mapped post offices, district, and state.
- `GET /locations/lookup?city_id=` — Full location details for a single city record.

## Autofill Workflow
1. **Vehicle:** Search model (`GET /vehicles/search`) or pick Brand → Model → Manufacturing Year → Year-compatible Variant → auto-fetch `GET /vehicles/specifications`. Multiple matching configs display selectable pills; NULL fields show `"Not available"`. Manual fields (color, km driven, owners, condition) remain user-entered.
2. **Location:** Search Listed City and Registered City via debounced `AutocompleteSelect` → automatically populates read-only State & District. Duplicate city names display State/District side-by-side. Optional PIN code lookup shows post offices, district, and state.

## ML Compatibility Rules
- Every master table stores both a human-readable `name` (e.g., `Maruti Suzuki`) and the exact `ml_value` expected by `final_car_price_model.pkl` (e.g., `maruti`).
- `PredictionForm.jsx` sends **only** the 18 verified `PredictionRequest` fields with exact `ml_value` strings to `POST /predict`.
- Database IDs, `color`, `engine_type`, `engine_cc`, `cylinders`, `seating_capacity`, `district`, and `pincode` are **never** sent to the ML model.

## Limitations & Missing Data Handling
- `Carprice.csv` does not include `engine_type`, `engine_cc`, `cylinders`, `seating_capacity`, districts, or PIN codes. These display as `"Not available"` until verified external datasets (vehicle specs, LGD, India Post) are imported.
- PIN code lookup returns an informative empty-state message until an India Post dataset is imported.
- Existing `/options`, `/predict`, `/depreciation/predict`, and `/depreciation/mileage-impact` endpoints continue working unchanged.
