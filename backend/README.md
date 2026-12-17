# Backend

This FastAPI service uses the supplied `final_car_price_model.pkl` unchanged. It is a fitted scikit-learn 1.9.0 pipeline, not a model that needs retraining.

## Run locally

From this `backend` directory:

```powershell
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

The API is available at `http://localhost:8000`; interactive API docs are at `http://localhost:8000/docs`.

Set `FRONTEND_ORIGINS` to a comma-separated list before starting the server to permit a production web origin:

```powershell
$env:FRONTEND_ORIGINS="http://localhost:5173,https://your-frontend.example"
uvicorn main:app --reload
```

## Endpoints

- `GET /` — service status
- `GET /health` — model-load status
- `GET /options` — dropdown values fitted from the model/data, including Make → Model relationships
- `POST /predict` — validated price prediction

Example request:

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

The training reference year is 2021. The API derives `car_age`, `car_age_squared`, and `kms_per_year` using the notebook's original calculation before calling the saved pipeline.
