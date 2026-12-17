# Second-Hand Car Price Predictor

A full React + FastAPI web application for estimating a second-hand car’s selling price. It uses the supplied trained model without retraining or replacing it.

## Verified ML contract

The original files in the parent project were inspected before implementation. The supplied filenames are `final_car_price_model.pkl`, `Carprice.csv`, and `Second_hand_car_price.ipynb` (not the suffixed/lower-case alternatives referenced in the prior Streamlit script).

`final_car_price_model.pkl` is a fitted scikit-learn **1.9.0 Pipeline** containing:

- a `ColumnTransformer` with median imputation + `StandardScaler` for numeric columns;
- most-frequent imputation + `OneHotEncoder(handle_unknown="ignore")` for categorical columns; and
- a `RandomForestRegressor(n_estimators=200, random_state=42, n_jobs=-1)`.

The saved pipeline expects exactly these raw columns, in this order:

```text
car_name, yr_mfr, car_age, car_age_squared, kms_run, kms_per_year,
fuel_type, body_type, transmission, make, model, variant, city,
registered_city, registered_state, total_owners, car_rating,
warranty_avail, assured_buy, is_hot, reserved
```

Numeric inputs are `yr_mfr`, `car_age`, `car_age_squared`, `kms_run`, `kms_per_year`, `total_owners`, and the four `0`/`1` listing flags. The remaining eleven inputs are categorical. The pipeline generates 1,643 transformed features internally. Unseen category values do not crash the predictor because its fitted encoder ignores unknown categories; the UI nevertheless uses model/data-derived options to keep normal inputs in-distribution.

The notebook’s feature engineering is preserved exactly, using the maximum training advertisement year, **2021**:

```text
car_age = 2021 - yr_mfr
age_for_calculation = max(car_age, 1)
kms_per_year = kms_run / age_for_calculation
car_age_squared = car_age ** 2
```

## Stack

- Frontend: React, Vite, JavaScript, responsive CSS
- Backend: Python, FastAPI, Uvicorn, joblib, pandas, scikit-learn
- Model: the original serialized scikit-learn pipeline

## Project structure

```text
car-price-predictor/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── final_car_price_model.pkl
│   ├── Carprice.csv
│   └── README.md
├── frontend/
│   ├── src/
│   │   ├── components/PredictionForm.jsx
│   │   ├── components/PredictionResult.jsx
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── main.jsx
│   ├── .env
│   ├── index.html
│   ├── package.json
│   └── README.md
└── README.md
```

## Run the complete app

Use two PowerShell terminals.

### 1. Backend

```powershell
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Verify `http://localhost:8000/health` returns `{"status":"ok","model_loaded":true}`.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The default `frontend/.env` already points to the local API.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/` | Basic API status |
| GET | `/health` | Confirms whether the serialized model loaded |
| GET | `/options` | Returns model-aligned dropdown options and relationships |
| POST | `/predict` | Validates input, engineers features, and predicts price |

Example `POST /predict` body:

```json
{
  "car_name": "maruti swift",
  "make": "maruti",
  "model": "swift",
  "variant": "vxi",
  "yr_mfr": 2018,
  "kms_run": 35000,
  "fuel_type": "petrol",
  "body_type": "hatchback",
  "transmission": "manual",
  "city": "noida",
  "registered_city": "noida",
  "registered_state": "uttar pradesh",
  "total_owners": 1,
  "car_rating": "good",
  "warranty_avail": 1,
  "assured_buy": 1,
  "is_hot": 0,
  "reserved": 0
}
```

Example response:

```json
{
  "success": true,
  "predicted_price": 561690,
  "currency": "INR"
}
```

## Configuration and troubleshooting

- **Model does not load:** install the pinned `scikit-learn==1.9.0` requirement. That is the version stored inside the supplied pickle.
- **Frontend says it cannot connect:** start Uvicorn, then confirm `VITE_API_URL` in `frontend/.env` matches it. Restart Vite after editing `.env`.
- **CORS failure in production:** the local defaults allow both `localhost:5173` and `127.0.0.1:5173`. Set `FRONTEND_ORIGINS` on the backend to the exact deployed frontend origin (comma-separated for more than one), then restart Uvicorn.
- **Invalid input:** the API returns a validation response rather than passing malformed data to the model. Use a manufacturing year from 1996–2021, non-negative kilometers, one or more owners, and `0`/`1` flags.
- **Unrecognized category:** select an option served by `/options`. The saved encoder safely ignores a category outside training data, but the estimate may be less informative.

The legacy `app.py` reads `carprice.csv`, but the actual dataset is named `Carprice.csv`. This deployment uses the copied, correctly cased `backend/Carprice.csv` and reads it only once at startup for UI metadata—not on each prediction.
