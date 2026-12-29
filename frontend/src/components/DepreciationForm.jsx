import { useMemo, useState } from "react";

function choose(list, preferred) {
  return list?.includes(preferred) ? preferred : list?.[0] || "";
}

function buildInitialState(options) {
  const make = choose(options?.make, "maruti");
  const model = choose(options?.models_by_make?.[make], "swift");
  const maxYear = options?.reference_year || 2021;

  return {
    priceMode: options ? "ml_model" : "manual",
    current_price: "550000",
    make,
    model,
    variant: choose(options?.variants_by_model?.[model], "vxi"),
    car_name: choose(options?.car_names_by_model?.[model], `${make} ${model}`.trim()),
    yr_mfr: String(Math.min(2018, maxYear)),
    kms_run: "35000",
    expected_annual_kms: "12000",
    fuel_type: choose(options?.fuel_type, "petrol"),
    body_type: choose(options?.body_type, "hatchback"),
    transmission: choose(options?.transmission, "manual"),
    city: choose(options?.city, "noida"),
    registered_city: choose(options?.registered_city, "noida"),
    registered_state: choose(options?.registered_state, "uttar pradesh"),
    total_owners: "1",
    car_rating: choose(options?.car_rating, "good"),
    forecast_years: "3",
  };
}

function DepreciationForm({ options, isSubmitting, onSubmit }) {
  const [form, setForm] = useState(() => buildInitialState(options));
  const [errors, setErrors] = useState({});

  const minYear = options?.years?.minimum || 1996;
  const maxYear = options?.reference_year || 2021;

  const modelOptions = useMemo(
    () => (options?.models_by_make?.[form.make] || []),
    [options, form.make],
  );
  const variantOptions = useMemo(
    () => (options?.variants_by_model?.[form.model] || []),
    [options, form.model],
  );

  function handleChange(event) {
    const { name, value } = event.target;
    setErrors((prev) => ({ ...prev, [name]: undefined }));

    setForm((prev) => {
      if (name === "make") {
        const nextModels = options?.models_by_make?.[value] || [];
        const nextModel = nextModels[0] || "";
        const nextVariants = options?.variants_by_model?.[nextModel] || [];
        const nextCarNames = options?.car_names_by_model?.[nextModel] || [];
        return {
          ...prev,
          make: value,
          model: nextModel,
          variant: nextVariants[0] || "",
          car_name: nextCarNames[0] || `${value} ${nextModel}`.trim(),
        };
      }
      if (name === "model") {
        const nextVariants = options?.variants_by_model?.[value] || [];
        const nextCarNames = options?.car_names_by_model?.[value] || [];
        return {
          ...prev,
          model: value,
          variant: nextVariants[0] || "",
          car_name: nextCarNames[0] || `${prev.make} ${value}`.trim(),
        };
      }
      return { ...prev, [name]: value };
    });
  }

  function validate() {
    const nextErrors = {};
    const yr = Number(form.yr_mfr);
    const kms = Number(form.kms_run);
    const annualKms = Number(form.expected_annual_kms);

    if (!Number.isInteger(yr) || yr < 1900 || yr > maxYear) {
      nextErrors.yr_mfr = `Enter a valid year between 1900 and ${maxYear}.`;
    }
    if (!Number.isFinite(kms) || kms < 0 || kms > 5000000) {
      nextErrors.kms_run = "Kilometers driven must be 0 or greater.";
    }
    if (!Number.isFinite(annualKms) || annualKms < 0 || annualKms > 200000) {
      nextErrors.expected_annual_kms = "Enter expected annual driving between 0 and 200,000 km.";
    }
    if (form.priceMode === "manual") {
      const price = Number(form.current_price);
      if (!Number.isFinite(price) || price <= 0) {
        nextErrors.current_price = "Enter a current car price greater than ₹0.";
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) return;

    const payload = {
      yr_mfr: Number(form.yr_mfr),
      kms_run: Math.round(Number(form.kms_run)),
      expected_annual_kms: Math.round(Number(form.expected_annual_kms)),
      fuel_type: form.fuel_type || "petrol",
      transmission: form.transmission || "manual",
      make: form.make || null,
      model: form.model || null,
      variant: form.variant || null,
      car_rating: form.car_rating || "good",
      forecast_years: Number(form.forecast_years),
    };

    if (form.priceMode === "manual") {
      payload.current_price = Number(form.current_price);
    } else {
      payload.vehicle_details = {
        car_name: form.car_name || `${form.make} ${form.model}`.trim() || "unknown car",
        make: form.make,
        model: form.model,
        variant: form.variant || "base",
        yr_mfr: Number(form.yr_mfr),
        kms_run: Math.round(Number(form.kms_run)),
        fuel_type: form.fuel_type || "petrol",
        body_type: form.body_type || "hatchback",
        transmission: form.transmission || "manual",
        city: form.city || "noida",
        registered_city: form.registered_city || "noida",
        registered_state: form.registered_state || "uttar pradesh",
        total_owners: Number(form.total_owners || 1),
        car_rating: form.car_rating || "good",
        warranty_avail: 0,
        assured_buy: 0,
        is_hot: 0,
        reserved: 0,
      };
    }

    onSubmit(payload);
  }

  return (
    <form className="dep-form" onSubmit={handleSubmit} noValidate>
      <div className="dep-mode-row" role="radiogroup" aria-label="Starting price source">
        <button
          type="button"
          className={`dep-mode-btn ${form.priceMode === "ml_model" ? "active" : ""}`}
          onClick={() => setForm((prev) => ({ ...prev, priceMode: "ml_model" }))}
          disabled={!options}
        >
          Use ML Model Estimate
        </button>
        <button
          type="button"
          className={`dep-mode-btn ${form.priceMode === "manual" ? "active" : ""}`}
          onClick={() => setForm((prev) => ({ ...prev, priceMode: "manual" }))}
        >
          Enter Current Price Manually
        </button>
      </div>

      <fieldset disabled={isSubmitting}>
        <div className="dep-form-grid">
          {form.priceMode === "manual" && (
            <label className="field">
              <span>Current Estimated Price (INR)</span>
              <input
                type="number"
                name="current_price"
                min="1"
                step="1000"
                value={form.current_price}
                onChange={handleChange}
                aria-invalid={Boolean(errors.current_price)}
              />
              {errors.current_price && <small>{errors.current_price}</small>}
            </label>
          )}

          {options ? (
            <>
              <label className="field">
                <span>Make</span>
                <select name="make" value={form.make} onChange={handleChange}>
                  {options.make.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Model</span>
                <select name="model" value={form.model} onChange={handleChange}>
                  {modelOptions.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Variant</span>
                <select name="variant" value={form.variant} onChange={handleChange}>
                  {variantOptions.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </>
          ) : null}

          <label className="field">
            <span>Manufacturing Year ({minYear}–{maxYear})</span>
            <input
              type="number"
              name="yr_mfr"
              min={1900}
              max={maxYear}
              value={form.yr_mfr}
              onChange={handleChange}
              aria-invalid={Boolean(errors.yr_mfr)}
            />
            {errors.yr_mfr && <small>{errors.yr_mfr}</small>}
          </label>

          <label className="field">
            <span>Current Kilometers Driven</span>
            <div className="input-with-unit">
              <input
                type="number"
                name="kms_run"
                min="0"
                step="500"
                value={form.kms_run}
                onChange={handleChange}
                aria-invalid={Boolean(errors.kms_run)}
              />
              <span className="unit">km</span>
            </div>
            {errors.kms_run && <small>{errors.kms_run}</small>}
          </label>

          <label className="field">
            <span>Expected Driving / Year</span>
            <div className="input-with-unit">
              <input
                type="number"
                name="expected_annual_kms"
                min="0"
                step="1000"
                value={form.expected_annual_kms}
                onChange={handleChange}
                aria-invalid={Boolean(errors.expected_annual_kms)}
              />
              <span className="unit">km</span>
            </div>
            {errors.expected_annual_kms && <small>{errors.expected_annual_kms}</small>}
          </label>

          <label className="field">
            <span>Fuel Type</span>
            <select name="fuel_type" value={form.fuel_type} onChange={handleChange}>
              {(options?.fuel_type || ["petrol", "diesel", "petrol & cng", "petrol & lpg", "electric"]).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Transmission</span>
            <select name="transmission" value={form.transmission} onChange={handleChange}>
              {(options?.transmission || ["manual", "automatic"]).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Vehicle Condition</span>
            <select name="car_rating" value={form.car_rating} onChange={handleChange}>
              {(options?.car_rating || ["great", "good", "fair", "overpriced"]).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          {form.priceMode === "ml_model" && options && (
            <>
              <label className="field">
                <span>Body Type</span>
                <select name="body_type" value={form.body_type} onChange={handleChange}>
                  {options.body_type.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>City</span>
                <select name="city" value={form.city} onChange={handleChange}>
                  {options.city.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Previous Owners</span>
                <select name="total_owners" value={form.total_owners} onChange={handleChange}>
                  {(options.total_owners || [1, 2, 3, 4]).map((item) => (
                    <option key={item} value={String(item)}>{item}</option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>

        <div className="dep-forecast-bar">
          <span className="dep-forecast-label">Forecast Period</span>
          <div className="dep-pill-group">
            {["3", "4", "5"].map((yr) => (
              <button
                key={yr}
                type="button"
                className={`dep-pill ${form.forecast_years === yr ? "active" : ""}`}
                onClick={() => setForm((prev) => ({ ...prev, forecast_years: yr }))}
              >
                {yr} Years
              </button>
            ))}
          </div>
        </div>

        <button className="predict-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <span className="button-spinner" /> Calculating depreciation…
            </>
          ) : (
            "Analyze Depreciation"
          )}
        </button>
      </fieldset>
    </form>
  );
}

export default DepreciationForm;
