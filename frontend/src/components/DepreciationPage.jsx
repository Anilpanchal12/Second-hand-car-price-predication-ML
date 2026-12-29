import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DepreciationForm from "./DepreciationForm";
import { MileageImpactChart, YearlyDepreciationChart } from "./DepreciationCharts";
import DepreciationTable from "./DepreciationTable";
import { formatINR, formatNumber, formatPct } from "../utils/formatters";
import "./DepreciationPage.css";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

function DepreciationPage() {
  const [options, setOptions] = useState(null);
  const [optionsError, setOptionsError] = useState("");
  const [forecast, setForecast] = useState(null);
  const [mileageImpact, setMileageImpact] = useState(null);
  const [requestError, setRequestError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOptions() {
      try {
        const response = await fetch(`${API_URL}/options`, { signal: controller.signal });
        if (!response.ok) throw new Error("Options unavailable");
        const data = await response.json();
        setOptions(data);
      } catch (err) {
        if (err.name !== "AbortError") {
          setOptionsError(
            "Vehicle dropdown options could not be loaded. You can still enter the current price manually.",
          );
        }
      }
    }

    loadOptions();
    return () => controller.abort();
  }, []);

  async function handleAnalyze(payload) {
    setIsSubmitting(true);
    setRequestError("");

    try {
      const mileagePayload = {
        yr_mfr: payload.yr_mfr,
        kms_run: payload.kms_run,
        fuel_type: payload.fuel_type,
        transmission: payload.transmission,
        car_rating: payload.car_rating,
        forecast_years: payload.forecast_years,
        scenarios: [5000, 10000, 15000, 20000],
      };

      if (payload.current_price != null) {
        mileagePayload.current_price = payload.current_price;
      } else {
        mileagePayload.vehicle_details = payload.vehicle_details;
      }

      const [forecastRes, mileageRes] = await Promise.all([
        fetch(`${API_URL}/depreciation/predict`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
        fetch(`${API_URL}/depreciation/mileage-impact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mileagePayload),
        }),
      ]);

      const forecastData = await forecastRes.json();
      if (!forecastRes.ok || !forecastData.success) {
        throw new Error(forecastData.detail || "Unable to compute depreciation forecast.");
      }

      const mileageData = await mileageRes.json();
      if (!mileageRes.ok || !mileageData.success) {
        throw new Error(mileageData.detail || "Unable to compute mileage impact.");
      }

      setForecast(forecastData);
      setMileageImpact(mileageData);
    } catch (err) {
      if (err instanceof TypeError) {
        setRequestError("Unable to connect to the backend server. Please make sure FastAPI is running.");
      } else {
        setRequestError(err.message || "Depreciation analysis failed. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="app-shell dep-shell">
      <nav className="dep-topbar" aria-label="Navigation">
        <Link to="/" className="dep-brand">🚗 CarValuate</Link>
        <div className="dep-nav-links">
          <Link to="/predict" className="dep-nav-link">Price Predictor</Link>
          <span className="dep-nav-link active">Depreciation Analysis</span>
        </div>
      </nav>

      <header className="hero dep-hero">
        <p className="eyebrow">FUTURE VALUE ANALYTICS</p>
        <h1>Car Depreciation Analysis</h1>
        <p>
          Estimate how a used vehicle&apos;s value may change over the next 3 to 5 years using
          transparent, documented depreciation assumptions.
        </p>
      </header>

      <div className="dep-notice" role="note">
        <strong>Methodology Notice:</strong> Starting values can come from our{" "}
        <span className="dep-badge dep-badge-ml">ML Model Estimate</span> (trained on 2021 listings,
        max year {options?.reference_year || 2021}), while future-year curves are{" "}
        <span className="dep-badge dep-badge-est">Assumption-Based Estimates</span> — not direct ML
        extrapolations or guaranteed resale prices.
      </div>

      {optionsError && (
        <div className="message dep-warn">{optionsError}</div>
      )}

      <section className="dep-card" aria-labelledby="forecast-form-heading">
        <div className="card-heading">
          <div>
            <p className="eyebrow">INPUTS</p>
            <h2 id="forecast-form-heading">Configure your vehicle &amp; forecast</h2>
          </div>
          <span className="secure-note">● 3–5 Year Projection</span>
        </div>

        <DepreciationForm
          options={options}
          isSubmitting={isSubmitting}
          onSubmit={handleAnalyze}
        />

        {requestError && (
          <div className="message message-error" role="alert" style={{ marginTop: "16px" }}>
            {requestError}
          </div>
        )}
      </section>

      {forecast && (
        <>
          <section className="dep-kpi-grid" aria-label="Depreciation summary">
            <article className="dep-kpi dep-kpi-primary">
              <div className="dep-kpi-top">
                <span>Current Estimated Value</span>
                <span className={`dep-badge ${forecast.price_source === "ml_model" ? "dep-badge-ml" : "dep-badge-est"}`}>
                  {forecast.price_source === "ml_model" ? "ML Model" : "Manual"}
                </span>
              </div>
              <strong>{formatINR(forecast.current_price)}</strong>
              <small>Reference year {forecast.reference_year} · Age {forecast.vehicle_age} yrs</small>
            </article>

            <article className="dep-kpi">
              <div className="dep-kpi-top">
                <span>Value After {forecast.forecast_years} Years</span>
                <span className="dep-badge dep-badge-est">Projected</span>
              </div>
              <strong>{formatINR(forecast.final_estimated_value)}</strong>
              <small>Calendar year {forecast.reference_year + forecast.forecast_years}</small>
            </article>

            <article className="dep-kpi">
              <div className="dep-kpi-top">
                <span>Total Depreciation</span>
              </div>
              <strong className="dep-loss">{formatINR(forecast.total_depreciation)}</strong>
              <small>{formatPct(forecast.total_depreciation_pct)} over {forecast.forecast_years} years</small>
            </article>

            <article className="dep-kpi">
              <div className="dep-kpi-top">
                <span>Avg. Annual Depreciation</span>
              </div>
              <strong>{formatPct(forecast.average_annual_depreciation_pct)}</strong>
              <small>Simple yearly average of total loss</small>
            </article>
          </section>

          <section className="dep-card" aria-labelledby="yearly-chart-heading">
            <div className="dep-section-header">
              <div>
                <p className="eyebrow">VALUE TRAJECTORY</p>
                <h2 id="yearly-chart-heading">Yearly Depreciation Curve</h2>
                <p className="dep-subtitle">
                  Hover over any year to inspect estimated value and year-over-year depreciation in INR.
                </p>
              </div>
              <span className="dep-badge dep-badge-est">Assumption-Based</span>
            </div>

            <YearlyDepreciationChart data={forecast.yearly_breakdown} />
            <DepreciationTable rows={forecast.yearly_breakdown} />
          </section>

          {mileageImpact && (
            <section className="dep-card" aria-labelledby="mileage-heading">
              <div className="dep-section-header">
                <div>
                  <p className="eyebrow">DRIVING HABITS</p>
                  <h2 id="mileage-heading">Impact of Kilometers Driven</h2>
                  <p className="dep-subtitle">{mileageImpact.disclaimer}</p>
                </div>
              </div>

              <MileageImpactChart scenarios={mileageImpact.scenarios} />

              <div className="dep-table-wrap">
                <table className="dep-table">
                  <thead>
                    <tr>
                      <th>Annual Driving</th>
                      <th className="num">Total Est. Odometer</th>
                      <th className="num">Resale Value ({mileageImpact.forecast_years} Yrs)</th>
                      <th className="num">Total Depreciation</th>
                      <th className="num">Diff vs Lowest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mileageImpact.scenarios.map((row) => (
                      <tr key={row.annual_kms}>
                        <td><strong>{formatNumber(row.annual_kms)} km / yr</strong></td>
                        <td className="num">{formatNumber(row.projected_total_kms)} km</td>
                        <td className="num"><strong>{formatINR(row.final_estimated_value)}</strong></td>
                        <td className="num dep-loss">
                          {formatINR(row.total_depreciation)} ({formatPct(row.total_depreciation_pct)})
                        </td>
                        <td className="num">
                          {row.difference_from_lowest_mileage === 0
                            ? "Baseline"
                            : formatINR(row.difference_from_lowest_mileage)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <section className="dep-card dep-assumptions" aria-labelledby="assumptions-heading">
        <p className="eyebrow">TRANSPARENCY</p>
        <h3 id="assumptions-heading">Key Depreciation Assumptions &amp; Limitations</h3>
        <ul>
          <li>
            Base annual declining-balance rates taper with vehicle age: <strong>15%</strong> (0–1 yrs),{" "}
            <strong>12%</strong> (2–3 yrs), <strong>10%</strong> (4–5 yrs), <strong>8%</strong> (6–8 yrs),{" "}
            <strong>7%</strong> (9–12 yrs), and <strong>5%</strong> (13+ yrs).
          </li>
          <li>
            Driving distance adjusts the annual rate by <strong>±0.3% per 1,000 km/yr</strong> relative to a{" "}
            <strong>12,000 km/yr</strong> baseline (clamped between -2.5% and +5.0%).
          </li>
          <li>
            Fuel, transmission, and condition adjustments are documented heuristic modifiers, not trained
            from multi-year longitudinal resale data. Values floor at 10% of the starting price.
          </li>
        </ul>
      </section>
    </main>
  );
}

export default DepreciationPage;
