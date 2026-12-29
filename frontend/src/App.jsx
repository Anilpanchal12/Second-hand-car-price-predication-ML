import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PredictionForm from "./components/PredictionForm";
import PredictionResult from "./components/PredictionResult";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

function App() {
  const [options, setOptions] = useState(null);
  const [optionsError, setOptionsError] = useState("");
  const [prediction, setPrediction] = useState(null);
  const [requestError, setRequestError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOptions() {
      try {
        setOptionsError("");
        const response = await fetch(`${API_URL}/options`, { signal: controller.signal });
        if (!response.ok) {
          throw new Error("The prediction service is not ready.");
        }
        const data = await response.json();
        if (!data || !Array.isArray(data.make) || !data.models_by_make) {
          throw new Error("The prediction service returned invalid vehicle options.");
        }
        setOptions(data);
      } catch (error) {
        if (error.name !== "AbortError") {
          setOptionsError(
            "Unable to connect to the prediction server. Please make sure the backend is running.",
          );
        }
      }
    }

    loadOptions();
    return () => controller.abort();
  }, []);

  async function handlePrediction(payload) {
    setIsSubmitting(true);
    setRequestError("");
    setPrediction(null);

    try {
      const response = await fetch(`${API_URL}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The prediction server returned an invalid response.");
      }

      if (!response.ok || !data.success || !Number.isFinite(data.predicted_price)) {
        if (response.status === 422) {
          throw new Error("Please correct the highlighted vehicle details and try again.");
        }
        throw new Error(data.detail || "The prediction could not be completed. Please try again.");
      }

      setPrediction(data);
    } catch (error) {
      if (error instanceof TypeError) {
        setRequestError(
          "Unable to connect to the prediction server. Please make sure the backend is running.",
        );
      } else {
        setRequestError(error.message || "The prediction could not be completed. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="app-shell">
      <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">SMART VEHICLE VALUATION</p>
        <h1 id="page-title">🚗 Second-Hand Car Price Predictor</h1>
        <p>Estimate the market price of your used car using machine learning.</p>
        <p style={{ marginTop: "12px" }}>
          <Link to="/depreciation" style={{ color: "#147b70", fontWeight: 700, textDecoration: "none" }}>
            Explore Car Depreciation Analysis →
          </Link>
        </p>
      </section>

      <section className="workspace" aria-label="Car valuation form">
        <div className="form-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">VEHICLE DETAILS</p>
              <h2>Tell us about the car</h2>
            </div>
            <span className="secure-note">● Model-ready data</span>
          </div>

          {optionsError ? (
            <div className="message message-error" role="alert">
              {optionsError}
            </div>
          ) : options ? (
            <PredictionForm
              options={options}
              isSubmitting={isSubmitting}
              onSubmit={handlePrediction}
            />
          ) : (
            <div className="loading-options" aria-live="polite">
              <span className="spinner" /> Loading vehicle options…
            </div>
          )}
        </div>

        <aside className="results-column" aria-live="polite">
          {requestError && (
            <div className="message message-error" role="alert">
              {requestError}
            </div>
          )}
          <PredictionResult result={prediction} />
          <div className="insight-card">
            <span className="insight-icon">✦</span>
            <div>
              <h3>How this estimate works</h3>
              <p>
                The model considers the car’s age, usage, ownership, features, and listing location.
              </p>
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

export default App;
