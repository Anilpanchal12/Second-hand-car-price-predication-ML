"""FastAPI service for the verified second-hand car price model.

The saved artifact is deliberately used as-is.  It is a complete sklearn
Pipeline, so this module supplies its raw input columns in the exact order in
which the pipeline was trained.
"""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, model_validator


logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())
logger = logging.getLogger("car_price_predictor")

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "final_car_price_model.pkl"
DATA_PATH = BASE_DIR / "Carprice.csv"

# Verified from Second_hand_car_price.ipynb: max(df_clean["ad_year"]) is 2021.
REFERENCE_YEAR = 2021

# Verified from final_car_price_model.pkl's Pipeline.feature_names_in_.
MODEL_FEATURES = [
    "car_name",
    "yr_mfr",
    "car_age",
    "car_age_squared",
    "kms_run",
    "kms_per_year",
    "fuel_type",
    "body_type",
    "transmission",
    "make",
    "model",
    "variant",
    "city",
    "registered_city",
    "registered_state",
    "total_owners",
    "car_rating",
    "warranty_avail",
    "assured_buy",
    "is_hot",
    "reserved",
]

NUMERIC_FEATURES = [
    "yr_mfr",
    "car_age",
    "car_age_squared",
    "kms_run",
    "kms_per_year",
    "total_owners",
    "warranty_avail",
    "assured_buy",
    "is_hot",
    "reserved",
]

CATEGORICAL_FEATURES = [
    "car_name",
    "fuel_type",
    "body_type",
    "transmission",
    "make",
    "model",
    "variant",
    "city",
    "registered_city",
    "registered_state",
    "car_rating",
]

TEXT_FIELD = Field(min_length=1, max_length=200)


class PredictionRequest(BaseModel):
    """The user-provided (pre-feature-engineering) prediction payload."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    car_name: str = TEXT_FIELD
    make: str = TEXT_FIELD
    model: str = TEXT_FIELD
    variant: str = TEXT_FIELD
    yr_mfr: int = Field(ge=1900, le=REFERENCE_YEAR)
    kms_run: int = Field(ge=0, le=5_000_000)
    fuel_type: str = TEXT_FIELD
    body_type: str = TEXT_FIELD
    transmission: str = TEXT_FIELD
    city: str = TEXT_FIELD
    registered_city: str = TEXT_FIELD
    registered_state: str = TEXT_FIELD
    total_owners: int = Field(ge=1, le=20)
    car_rating: str = TEXT_FIELD
    warranty_avail: int = Field(ge=0, le=1)
    assured_buy: int = Field(ge=0, le=1)
    is_hot: int = Field(ge=0, le=1)
    reserved: int = Field(ge=0, le=1)

    @model_validator(mode="after")
    def validate_manufacturing_year(self) -> "PredictionRequest":
        # A later year would create a negative age, which is outside the
        # training feature engineering and not a valid vehicle listing.
        if self.yr_mfr > REFERENCE_YEAR:
            raise ValueError(
                f"Manufacturing year cannot be later than the reference year ({REFERENCE_YEAR})."
            )
        return self


def _frontend_origins() -> list[str]:
    """Read allowed frontend origins from an environment variable."""
    configured = os.getenv("FRONTEND_ORIGINS") or os.getenv("FRONTEND_URL")
    if not configured:
        # Keep the requested localhost origin and the equivalent IPv4 dev
        # origin, which is useful on systems where localhost resolves to IPv6.
        return ["http://localhost:5173", "http://127.0.0.1:5173"]
    return [origin.strip() for origin in configured.split(",") if origin.strip()]


def _validate_loaded_model(model: Any) -> None:
    """Fail early if somebody places an incompatible model beside this API."""
    feature_names = list(getattr(model, "feature_names_in_", []))
    if feature_names != MODEL_FEATURES:
        raise ValueError(
            "The saved model's feature contract does not match the verified deployment contract."
        )

    if not hasattr(model, "named_steps") or not {"preprocessor", "model"}.issubset(model.named_steps):
        raise ValueError("The saved model is not the expected fitted sklearn Pipeline.")


def _build_options(model: Any) -> dict[str, Any]:
    """Load dropdown data once, using fitted encoder categories where possible."""
    preprocessor = model.named_steps["preprocessor"]
    categorical_pipeline = preprocessor.named_transformers_["cat"]
    encoder = categorical_pipeline.named_steps["onehot"]

    # Use fitted encoder categories—not guessed UI values—so dropdown values
    # always align with training. Unknown values are still safe because the
    # fitted encoder was trained with handle_unknown="ignore".
    category_options = {
        feature: sorted(str(value) for value in values)
        for feature, values in zip(CATEGORICAL_FEATURES, encoder.categories_)
    }

    dataset = pd.read_csv(DATA_PATH)
    # These are the same categorical missing-value fills used in notebook cells
    # 5 and 27 before the model was fitted.
    for column in (
        "transmission",
        "body_type",
        "car_rating",
        "registered_city",
        "registered_state",
    ):
        dataset[column] = dataset[column].fillna("Unknown")

    def sorted_unique(frame: pd.DataFrame, column: str) -> list[str]:
        return sorted({str(value) for value in frame[column].dropna().tolist()})

    models_by_make = {
        make: sorted_unique(group, "model")
        for make, group in dataset.groupby("make", sort=True)
    }
    variants_by_model = {
        model_name: sorted_unique(group, "variant")
        for model_name, group in dataset.groupby("model", sort=True)
    }
    car_names_by_model = {
        model_name: sorted_unique(group, "car_name")
        for model_name, group in dataset.groupby("model", sort=True)
    }

    return {
        "reference_year": REFERENCE_YEAR,
        "years": {
            "minimum": int(dataset["yr_mfr"].min()),
            "maximum": int(dataset["yr_mfr"].max()),
        },
        "total_owners": sorted(int(value) for value in dataset["total_owners"].unique()),
        **category_options,
        "models_by_make": models_by_make,
        "variants_by_model": variants_by_model,
        "car_names_by_model": car_names_by_model,
    }


def _make_model_input(payload: PredictionRequest) -> pd.DataFrame:
    """Reproduce the notebook's feature engineering exactly for one car."""
    # Notebook cell 56:
    # car_age = prediction_year - yr_mfr
    # age_for_calculation = max(car_age, 1)
    # kms_per_year = kms_run / age_for_calculation
    # car_age_squared = car_age ** 2
    car_age = REFERENCE_YEAR - payload.yr_mfr
    age_for_calculation = max(car_age, 1)
    kms_per_year = payload.kms_run / age_for_calculation
    car_age_squared = car_age**2

    row = {
        "car_name": payload.car_name,
        "yr_mfr": int(payload.yr_mfr),
        "car_age": int(car_age),
        "car_age_squared": int(car_age_squared),
        "kms_run": int(payload.kms_run),
        "kms_per_year": float(kms_per_year),
        "fuel_type": payload.fuel_type,
        "body_type": payload.body_type,
        "transmission": payload.transmission,
        "make": payload.make,
        "model": payload.model,
        "variant": payload.variant,
        "city": payload.city,
        "registered_city": payload.registered_city,
        "registered_state": payload.registered_state,
        "total_owners": int(payload.total_owners),
        "car_rating": payload.car_rating,
        "warranty_avail": int(payload.warranty_avail),
        "assured_buy": int(payload.assured_buy),
        "is_hot": int(payload.is_hot),
        "reserved": int(payload.reserved),
    }
    return pd.DataFrame([row], columns=MODEL_FEATURES)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load model and static dropdown metadata one time when the app starts."""
    app.state.model = None
    app.state.options = None
    app.state.model_load_error = None

    try:
        model = joblib.load(MODEL_PATH)
        _validate_loaded_model(model)
        app.state.model = model
        app.state.options = _build_options(model)
        logger.info("Model and dropdown options loaded successfully.")
    except Exception as exc:  # Keep /health available even when startup is unhealthy.
        app.state.model_load_error = str(exc)
        logger.exception("Unable to load prediction model.")

    yield

    app.state.model = None


app = FastAPI(
    title="Second-Hand Car Price Prediction API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_frontend_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def _loaded_model_or_error(request: Request) -> Any:
    model = getattr(request.app.state, "model", None)
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Prediction service is unavailable because the model could not be loaded.",
        )
    return model


@app.get("/")
def root(request: Request) -> dict[str, str | bool]:
    return {
        "service": "Second-Hand Car Price Prediction API",
        "status": "ok" if getattr(request.app.state, "model", None) is not None else "unavailable",
    }


@app.get("/health")
def health(request: Request) -> dict[str, bool | str]:
    model_loaded = getattr(request.app.state, "model", None) is not None
    return {"status": "ok" if model_loaded else "unavailable", "model_loaded": model_loaded}


@app.get("/options")
def options(request: Request) -> dict[str, Any]:
    _loaded_model_or_error(request)
    available_options = getattr(request.app.state, "options", None)
    if available_options is None:
        raise HTTPException(status_code=503, detail="Vehicle option data is unavailable.")
    return available_options


@app.post("/predict")
def predict(payload: PredictionRequest, request: Request) -> dict[str, bool | int | str]:
    model = _loaded_model_or_error(request)
    try:
        model_input = _make_model_input(payload)
        prediction = float(model.predict(model_input)[0])
    except Exception:
        logger.exception("Prediction failed for a validated request.")
        raise HTTPException(
            status_code=500,
            detail="Unable to generate a prediction for these vehicle details.",
        )

    return {
        "success": True,
        "predicted_price": int(round(prediction)),
        "currency": "INR",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
    )
