"""Transparent, assumption-based car depreciation calculator.

IMPORTANT:
The existing Random Forest price model (final_car_price_model.pkl) was trained
on a single cross-sectional snapshot (REFERENCE_YEAR = 2021) and should NOT be
extrapolated directly to forecast future resale prices.

This module isolates all future-year depreciation math behind a clean
interface so that a dedicated historical depreciation model can replace it
later without changing API routes or frontend components.
"""

from __future__ import annotations

from typing import Any


# Matches backend/main.py REFERENCE_YEAR so vehicle age aligns with the ML model.
REFERENCE_YEAR = 2021

SUPPORTED_FORECAST_YEARS = (3, 4, 5)
DEFAULT_MILEAGE_SCENARIOS = (5000, 10000, 15000, 20000)

# Documented assumption constants (annual declining-balance rates).
BASELINE_ANNUAL_KMS = 12_000
KMS_RATE_PER_1000 = 0.003  # +0.3% per year per 1,000 km/yr above baseline
MIN_KMS_ADJUSTMENT = -0.025
MAX_KMS_ADJUSTMENT = 0.05

MIN_ANNUAL_RATE = 0.02  # 2% minimum annual depreciation
MAX_ANNUAL_RATE = 0.30  # 30% maximum annual depreciation
MIN_RESIDUAL_RATIO = 0.10  # Floor at 10% of starting value

# Relative annual rate adjustments by fuel type (baseline: petrol = 0.0).
FUEL_TYPE_ADJUSTMENTS: dict[str, float] = {
    "petrol": 0.00,
    "diesel": 0.015,
    "petrol & cng": 0.010,
    "petrol & lpg": 0.020,
    "electric": 0.025,
}

# Relative annual rate adjustments by transmission (baseline: manual = 0.0).
TRANSMISSION_ADJUSTMENTS: dict[str, float] = {
    "manual": 0.00,
    "automatic": -0.005,
}

# Relative annual rate adjustments by vehicle condition/rating (baseline: good = 0.0).
CONDITION_ADJUSTMENTS: dict[str, float] = {
    "great": -0.010,
    "excellent": -0.010,
    "good": 0.00,
    "fair": 0.015,
    "average": 0.015,
    "overpriced": 0.025,
    "poor": 0.025,
}

METHODOLOGY_LABEL = "assumption_based_declining_balance"
METHODOLOGY_DESCRIPTION = (
    "Assumption-based declining-balance projection using vehicle age brackets, "
    "expected annual mileage relative to 12,000 km/year, fuel type, transmission, "
    "and reported condition. These are illustrative estimates, not ML predictions."
)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def base_rate_for_age(vehicle_age: int) -> float:
    """Return the documented base annual depreciation rate for a car's age."""
    if vehicle_age <= 1:
        return 0.15
    if vehicle_age <= 3:
        return 0.12
    if vehicle_age <= 5:
        return 0.10
    if vehicle_age <= 8:
        return 0.08
    if vehicle_age <= 12:
        return 0.07
    return 0.05


def get_assumptions_metadata() -> dict[str, Any]:
    """Return a JSON-serializable summary of all calculation assumptions."""
    return {
        "methodology": METHODOLOGY_LABEL,
        "description": METHODOLOGY_DESCRIPTION,
        "reference_year": REFERENCE_YEAR,
        "baseline_annual_kms": BASELINE_ANNUAL_KMS,
        "kms_rate_per_1000_above_baseline": KMS_RATE_PER_1000,
        "kms_adjustment_range": [MIN_KMS_ADJUSTMENT, MAX_KMS_ADJUSTMENT],
        "annual_rate_bounds": [MIN_ANNUAL_RATE, MAX_ANNUAL_RATE],
        "minimum_residual_ratio": MIN_RESIDUAL_RATIO,
        "age_bracket_base_rates": [
            {"age_range": "0–1 years", "annual_rate_pct": 15.0},
            {"age_range": "2–3 years", "annual_rate_pct": 12.0},
            {"age_range": "4–5 years", "annual_rate_pct": 10.0},
            {"age_range": "6–8 years", "annual_rate_pct": 8.0},
            {"age_range": "9–12 years", "annual_rate_pct": 7.0},
            {"age_range": "13+ years", "annual_rate_pct": 5.0},
        ],
        "fuel_type_adjustments_pct": {
            key: round(val * 100, 2) for key, val in FUEL_TYPE_ADJUSTMENTS.items()
        },
        "transmission_adjustments_pct": {
            key: round(val * 100, 2) for key, val in TRANSMISSION_ADJUSTMENTS.items()
        },
        "condition_adjustments_pct": {
            key: round(val * 100, 2) for key, val in CONDITION_ADJUSTMENTS.items()
        },
    }


def _rate_breakdown(
    vehicle_age: int,
    expected_annual_kms: int,
    fuel_type: str,
    transmission: str,
    car_rating: str | None = None,
) -> dict[str, float]:
    base_rate = base_rate_for_age(vehicle_age)
    kms_adj = _clamp(
        ((expected_annual_kms - BASELINE_ANNUAL_KMS) / 1000.0) * KMS_RATE_PER_1000,
        MIN_KMS_ADJUSTMENT,
        MAX_KMS_ADJUSTMENT,
    )
    fuel_adj = FUEL_TYPE_ADJUSTMENTS.get(fuel_type.strip().lower(), 0.0)
    trans_adj = TRANSMISSION_ADJUSTMENTS.get(transmission.strip().lower(), 0.0)
    cond_adj = (
        CONDITION_ADJUSTMENTS.get(car_rating.strip().lower(), 0.0)
        if car_rating
        else 0.0
    )
    effective_rate = _clamp(
        base_rate + kms_adj + fuel_adj + trans_adj + cond_adj,
        MIN_ANNUAL_RATE,
        MAX_ANNUAL_RATE,
    )
    return {
        "base_rate": base_rate,
        "mileage_adjustment": kms_adj,
        "fuel_adjustment": fuel_adj,
        "transmission_adjustment": trans_adj,
        "condition_adjustment": cond_adj,
        "effective_rate": effective_rate,
    }


def calculate_depreciation_forecast(
    *,
    current_price: float,
    yr_mfr: int,
    kms_run: int,
    expected_annual_kms: int,
    fuel_type: str,
    transmission: str,
    forecast_years: int,
    car_rating: str | None = None,
    reference_year: int = REFERENCE_YEAR,
    price_source: str = "user_provided",
) -> dict[str, Any]:
    """Calculate a yearly depreciation projection over 3, 4, or 5 years."""
    if current_price <= 0:
        raise ValueError("Current vehicle price must be greater than zero.")
    if yr_mfr > reference_year:
        raise ValueError(
            f"Manufacturing year cannot be later than the reference year ({reference_year})."
        )
    if kms_run < 0 or expected_annual_kms < 0:
        raise ValueError("Kilometers driven cannot be negative.")
    if forecast_years not in SUPPORTED_FORECAST_YEARS:
        raise ValueError("Forecast period must be 3, 4, or 5 years.")

    start_value = int(round(current_price))
    floor_value = int(round(start_value * MIN_RESIDUAL_RATIO))
    vehicle_age = max(0, reference_year - yr_mfr)

    yearly_breakdown: list[dict[str, Any]] = [
        {
            "year_index": 0,
            "label": "Current",
            "calendar_year": reference_year,
            "vehicle_age": vehicle_age,
            "projected_kms": int(kms_run),
            "estimated_value": start_value,
            "depreciation": 0,
            "depreciation_pct": 0.0,
            "cumulative_depreciation": 0,
            "cumulative_depreciation_pct": 0.0,
            "applied_annual_rate_pct": 0.0,
        }
    ]

    prev_value = start_value
    projected_kms = int(kms_run)

    for year_offset in range(1, forecast_years + 1):
        age_at_step = vehicle_age + year_offset - 1
        rates = _rate_breakdown(
            vehicle_age=age_at_step,
            expected_annual_kms=expected_annual_kms,
            fuel_type=fuel_type,
            transmission=transmission,
            car_rating=car_rating,
        )
        next_value = max(floor_value, int(round(prev_value * (1.0 - rates["effective_rate"]))))
        depreciation = prev_value - next_value
        depreciation_pct = round((depreciation / prev_value) * 100.0, 2) if prev_value > 0 else 0.0
        cumulative = start_value - next_value
        cumulative_pct = round((cumulative / start_value) * 100.0, 2) if start_value > 0 else 0.0
        projected_kms += int(expected_annual_kms)

        yearly_breakdown.append(
            {
                "year_index": year_offset,
                "label": f"Year {year_offset}",
                "calendar_year": reference_year + year_offset,
                "vehicle_age": vehicle_age + year_offset,
                "projected_kms": projected_kms,
                "estimated_value": next_value,
                "depreciation": depreciation,
                "depreciation_pct": depreciation_pct,
                "cumulative_depreciation": cumulative,
                "cumulative_depreciation_pct": cumulative_pct,
                "applied_annual_rate_pct": round(rates["effective_rate"] * 100.0, 2),
            }
        )
        prev_value = next_value

    final_value = yearly_breakdown[-1]["estimated_value"]
    total_depreciation = start_value - final_value
    total_depreciation_pct = round((total_depreciation / start_value) * 100.0, 2)
    average_annual_depreciation_pct = round(total_depreciation_pct / forecast_years, 2)

    return {
        "success": True,
        "currency": "INR",
        "price_source": price_source,
        "methodology": METHODOLOGY_LABEL,
        "disclaimer": (
            "Future resale values are assumption-based estimates, not guaranteed market prices "
            "or direct ML model extrapolations."
        ),
        "reference_year": reference_year,
        "vehicle_age": vehicle_age,
        "forecast_years": forecast_years,
        "current_price": start_value,
        "final_estimated_value": final_value,
        "total_depreciation": total_depreciation,
        "total_depreciation_pct": total_depreciation_pct,
        "average_annual_depreciation_pct": average_annual_depreciation_pct,
        "yearly_breakdown": yearly_breakdown,
        "assumptions": get_assumptions_metadata(),
    }


def calculate_mileage_impact(
    *,
    current_price: float,
    yr_mfr: int,
    kms_run: int,
    fuel_type: str,
    transmission: str,
    forecast_years: int,
    car_rating: str | None = None,
    scenarios: list[int] | None = None,
    reference_year: int = REFERENCE_YEAR,
) -> dict[str, Any]:
    """Compare depreciation across different annual driving distances."""
    annual_kms_list = sorted(set(scenarios if scenarios else DEFAULT_MILEAGE_SCENARIOS))
    if not annual_kms_list:
        raise ValueError("At least one annual mileage scenario is required.")
    if any(km < 0 for km in annual_kms_list):
        raise ValueError("Annual mileage scenarios cannot contain negative values.")

    results: list[dict[str, Any]] = []
    for annual_kms in annual_kms_list:
        forecast = calculate_depreciation_forecast(
            current_price=current_price,
            yr_mfr=yr_mfr,
            kms_run=kms_run,
            expected_annual_kms=annual_kms,
            fuel_type=fuel_type,
            transmission=transmission,
            forecast_years=forecast_years,
            car_rating=car_rating,
            reference_year=reference_year,
        )
        results.append(
            {
                "annual_kms": int(annual_kms),
                "projected_total_kms": forecast["yearly_breakdown"][-1]["projected_kms"],
                "final_estimated_value": forecast["final_estimated_value"],
                "total_depreciation": forecast["total_depreciation"],
                "total_depreciation_pct": forecast["total_depreciation_pct"],
                "average_annual_depreciation_pct": forecast["average_annual_depreciation_pct"],
                "yearly_values": [
                    {
                        "label": row["label"],
                        "calendar_year": row["calendar_year"],
                        "estimated_value": row["estimated_value"],
                    }
                    for row in forecast["yearly_breakdown"]
                ],
            }
        )

    best_final_value = results[0]["final_estimated_value"]
    for item in results:
        item["difference_from_lowest_mileage"] = item["final_estimated_value"] - best_final_value

    return {
        "success": True,
        "currency": "INR",
        "methodology": METHODOLOGY_LABEL,
        "disclaimer": (
            "Higher mileage generally increases wear and lowers resale value. "
            "Scenario differences reflect documented annual-rate adjustments around a "
            f"{BASELINE_ANNUAL_KMS:,} km/year baseline, not a trained depreciation ML model."
        ),
        "reference_year": reference_year,
        "current_price": int(round(current_price)),
        "forecast_years": forecast_years,
        "baseline_annual_kms": BASELINE_ANNUAL_KMS,
        "scenarios": results,
    }
