# Car Depreciation Analysis

## Feature Overview
The **Car Depreciation Analysis** feature estimates how a used vehicle's resale value may change over **3, 4, or 5 years**. It includes:

- **Yearly Depreciation Forecast** — KPI cards, interactive Recharts line chart, and yearly breakdown table (`Year | Est. Mileage | Estimated Value | Depreciation | Depreciation %`).
- **Mileage Impact Analysis** — Compares future resale values under **5,000 / 10,000 / 15,000 / 20,000 km/year** scenarios with a Recharts bar chart and comparison table.
- **Clear Source Labeling** — Explicitly separates **ML Model Estimates** (for starting prices within the 1996–2021 dataset range) from **Assumption-Based Projections** (for future years).

## Why Future Years Are NOT Predicted Directly by the Existing ML Model
The existing Random Forest model (`backend/final_car_price_model.pkl`) was trained on a **single cross-sectional snapshot** (`backend/Carprice.csv`, 7,400 rows, `yr_mfr` 1996–2021, `REFERENCE_YEAR = 2021`). It does not contain multi-year resale tracking for the same car across calendar years. Extrapolating `car_age` beyond the training distribution with a tree-based model produces unreliable, flat predictions.

Therefore:
- The **existing ML model** is reused strictly for **current starting value estimation** (within `yr_mfr <= 2021`).
- Future year-over-year values are computed by a **separate, transparent calculation module** (`backend/depreciation.py`) using documented declining-balance assumptions. It can be swapped for a dedicated historical depreciation model in the future without modifying API contracts or React components.

## Calculation Methodology & Assumptions
Each forecast year applies a declining-balance step starting from `current_price`:

$$\text{Value}_t = \max\left(\text{Floor},\ \text{round}\big(\text{Value}_{t-1} \times (1 - r_{\text{eff}})\big)\right)$$

where `Floor = 10%` of the starting price (`MIN_RESIDUAL_RATIO = 0.10`), and $r_{\text{eff}}$ is clamped to `[2%, 30%]` per year:

1. **Base Annual Rate by Vehicle Age** (at the start of each forecast year):
   - 0–1 years: **15.0%**
   - 2–3 years: **12.0%**
   - 4–5 years: **10.0%**
   - 6–8 years: **8.0%**
   - 9–12 years: **7.0%**
   - 13+ years: **5.0%**

2. **Annual Mileage Adjustment** (vs. `12,000 km/year` baseline):
   - `±0.3%` per year per `1,000 km/year` above or below baseline
   - Clamped between **-2.5%** and **+5.0%**

3. **Fuel Type Adjustment** (vs. petrol = `0.0%`):
   - `petrol`: `0.0%`
   - `diesel`: `+1.5%`
   - `petrol & cng`: `+1.0%`
   - `petrol & lpg`: `+2.0%`
   - `electric`: `+2.5%`

4. **Transmission Adjustment** (vs. manual = `0.0%`):
   - `manual`: `0.0%`
   - `automatic`: `-0.5%`

5. **Condition (`car_rating`) Adjustment** (vs. good = `0.0%`):
   - `great` / `excellent`: `-1.0%`
   - `good`: `0.0%`
   - `fair` / `average`: `+1.5%`
   - `overpriced` / `poor`: `+2.5%`

## API Endpoints

Existing endpoints (`GET /`, `GET /health`, `GET /options`, `POST /predict`) remain unchanged.

### 1. `POST /depreciation/predict`
Computes a 3, 4, or 5-year depreciation forecast. Provide **either** `current_price` (manual mode) **or** `vehicle_details` (ML model estimate mode).

**Key response fields:** `current_price`, `final_estimated_value`, `total_depreciation`, `total_depreciation_pct`, `average_annual_depreciation_pct`, `price_source` (`"ml_model"` or `"user_provided"`), `methodology`, `disclaimer`, `yearly_breakdown[]`, `assumptions`.

### 2. `POST /depreciation/mileage-impact`
Compares future depreciation across annual mileage scenarios (default: `[5000, 10000, 15000, 20000]`).

**Key response fields:** `scenarios[]` with `annual_kms`, `projected_total_kms`, `final_estimated_value`, `total_depreciation`, `total_depreciation_pct`, `difference_from_lowest_mileage`, and `yearly_values[]`.

## Limitations
- Future values are **assumption-based estimates**, not guaranteed resale prices or longitudinal ML forecasts.
- External market factors (inflation, fuel policy changes, model discontinuations, regional demand, accident history) are not captured.
- Model-based starting prices are bounded by `REFERENCE_YEAR = 2021` (`yr_mfr` 1900–2021, dataset covers 1996–2021).

## Testing & Verification Results
- **Unit & math checks (`backend/depreciation.py`) — PASSED:**
  - 3-year (`₹5,50,000` 2018 petrol manual): end `₹3,92,040`, loss `₹1,57,960` (`28.72%`, avg `9.57%/yr`).
  - 4-year: end `₹3,60,677`, loss `₹1,89,323` (`34.42%`, avg `8.61%/yr`).
  - 5-year: end `₹3,31,823`, loss `₹2,18,177` (`39.67%`, avg `7.93%/yr`).
  - Exact telescoping sum check (`sum(depreciation) == total_depreciation`) and monotonic non-increasing values verified.
  - Mileage impact monotonicity verified: 5k (`₹3,72,209`) > 10k (`₹3,42,985`) > 15k (`₹3,15,626`) > 20k (`₹2,90,042`).
  - Invalid inputs rejected with `ValueError` (future year, negative mileage, unsupported horizon, zero price).
- **Frontend production build (`npm run build`) — PASSED** (React + Vite + Recharts built cleanly into `dist/`).
- **In-process FastAPI endpoint & ML integration verification — PASSED:**
  - `GET /health` (`model_loaded: True`) and `GET /options` (27 makes loaded).
  - `POST /predict` (2018 Maruti Swift VXi petrol manual, 35k km): `₹5,61,690`.
  - `POST /depreciation/predict` (ML mode, 5 yrs): `₹5,61,690` → `₹3,38,875` (`39.67%` total loss, `price_source: "ml_model"`).
  - `POST /depreciation/mileage-impact` (5 yrs, `₹5,50,000` base): `5k -> ₹3,72,209`, `10k -> ₹3,42,985`, `15k -> ₹3,15,626`, `20k -> ₹2,90,042`.
  - Pydantic validation rejected `yr_mfr > 2021`, negative `kms_run`, missing price source, and unsupported `forecast_years = 7`.
  - Live `uvicorn` startup verified (`Model and dropdown options loaded successfully. Application startup complete.`).
