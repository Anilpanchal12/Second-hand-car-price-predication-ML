import { useCallback, useEffect, useRef, useState } from "react";
import AutocompleteSelect from "./AutocompleteSelect";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

function createInitialForm(options) {
  return {
    car_name: "",
    make: "",
    model: "",
    variant: "",
    yr_mfr: String(Math.min(2018, options.reference_year)),
    kms_run: "",
    fuel_type: "",
    body_type: "",
    transmission: "",
    city: "",
    registered_city: "",
    registered_state: "",
    total_owners: "1",
    car_rating: options.car_rating?.includes("good") ? "good" : options.car_rating?.[0] || "",
    warranty_avail: "1",
    assured_buy: "1",
    is_hot: "0",
    reserved: "0",
    // UI-only manual field (never sent to /predict)
    color: "",
  };
}

function SelectField({ label, name, value, values, onChange, error, disabled = false }) {
  const errorId = `${name}-error`;
  return (
    <label className="field" htmlFor={name}>
      <span>{label}</span>
      <select
        id={name}
        name={name}
        value={value}
        onChange={onChange}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      >
        <option value="">Select {label}</option>
        {values.map((option) => {
          const val = typeof option === "string" ? option : option.value;
          const lbl = typeof option === "string" ? option : option.label;
          return (
            <option key={val} value={val}>
              {lbl}
            </option>
          );
        })}
      </select>
      {error && <small id={errorId}>{error}</small>}
    </label>
  );
}

function NumberField({ label, name, value, onChange, error, min, max, step = 1, disabled, placeholder, unit }) {
  const errorId = `${name}-error`;
  return (
    <label className="field" htmlFor={name}>
      <span>{label}</span>
      <div className={unit ? "input-with-unit" : ""}>
        <input
          id={name}
          name={name}
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={onChange}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {error && <small id={errorId}>{error}</small>}
    </label>
  );
}

function ToggleField({ label, name, value, onChange, disabled }) {
  return (
    <div className="toggle-field">
      <span>{label}</span>
      <div
        className="toggle-control"
        onClick={() =>
          !disabled && onChange({ target: { name, value: value === "1" ? "0" : "1" } })
        }
      >
        <span className={value === "0" ? "active" : ""}>OFF</span>
        <div className={`toggle-track ${value === "1" ? "on" : ""}`}>
          <div className="toggle-thumb" />
        </div>
        <span className={value === "1" ? "active" : ""}>ON</span>
      </div>
    </div>
  );
}

function ProgressIndicator({ currentStep, steps }) {
  const progressPercent = ((currentStep - 1) / (steps.length - 1)) * 100;
  return (
    <div className="wizard-progress">
      <div className="progress-desktop">
        <div className="progress-line">
          <div className="progress-line-fill" style={{ width: `${progressPercent}%` }} />
        </div>
        {steps.map((s) => (
          <div
            key={s.id}
            className={`progress-step ${currentStep === s.id ? "active" : ""} ${
              currentStep > s.id ? "completed" : ""
            }`}
          >
            <div className="step-circle">{currentStep > s.id ? "✓" : s.id}</div>
            <div className="step-label">{s.title}</div>
          </div>
        ))}
      </div>
      <div className="progress-mobile">
        <div className="mobile-step-text">
          Step {currentStep} of {steps.length}
        </div>
        <h3 className="mobile-step-title">{steps[currentStep - 1].desc}</h3>
        <div className="mobile-progress-bar">
          <div className="mobile-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
    </div>
  );
}

function PredictionForm({ options, isSubmitting, onSubmit }) {
  const [currentStep, setCurrentStep] = useState(1);
  const [form, setForm] = useState(() => createInitialForm(options));
  const [errors, setErrors] = useState({});
  const topRef = useRef(null);

  // Master DB selection state (kept separate from ML form values)
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [availableYears, setAvailableYears] = useState([]);
  const [variants, setVariants] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedModel, setSelectedModel] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [specOptions, setSpecOptions] = useState([]);
  const [activeSpec, setActiveSpec] = useState(null);
  const [specLoading, setSpecLoading] = useState(false);

  // Location autofill display metadata
  const [listedLocation, setListedLocation] = useState(null);
  const [registeredLocation, setRegisteredLocation] = useState(null);
  const [pincodeMatch, setPincodeMatch] = useState(null);

  const steps = [
    { id: 1, title: "Vehicle", desc: "Smart Vehicle Lookup" },
    { id: 2, title: "Usage", desc: "Usage & Specifications" },
    { id: 3, title: "Location", desc: "Location & Registration" },
    { id: 4, title: "Condition", desc: "Condition & Features" },
    { id: 5, title: "Review", desc: "Review Your Car" },
  ];

  // Reset form when options load
  useEffect(() => {
    setForm(createInitialForm(options));
    setErrors({});
    setCurrentStep(1);
  }, [options]);

  // Load brands from master database
  useEffect(() => {
    fetch(`${API_URL}/vehicles/brands`)
      .then((res) => (res.ok ? res.json() : { brands: [] }))
      .then((data) => setBrands(data.brands || []))
      .catch(() => setBrands([]));
  }, []);

  // Load models when brand changes
  useEffect(() => {
    if (!selectedBrand) {
      setModels([]);
      return;
    }
    fetch(`${API_URL}/vehicles/models?brand_id=${selectedBrand.id}&limit=200`)
      .then((res) => (res.ok ? res.json() : { models: [] }))
      .then((data) => setModels(data.models || []))
      .catch(() => setModels([]));
  }, [selectedBrand]);

  // Load year-compatible variants when model or year changes
  useEffect(() => {
    if (!selectedModel) {
      setVariants([]);
      setAvailableYears([]);
      return;
    }
    const yr = Number(form.yr_mfr);
    const yearParam = Number.isInteger(yr) && yr >= 1900 ? `&year=${yr}` : "";
    fetch(`${API_URL}/vehicles/variants?model_id=${selectedModel.id}${yearParam}`)
      .then((res) => (res.ok ? res.json() : { variants: [], available_years: [] }))
      .then((data) => {
        setAvailableYears(data.available_years || []);
        const nextVariants = data.variants || [];
        setVariants(nextVariants);
        // Clear variant if incompatible with the selected year
        if (selectedVariant && !nextVariants.some((v) => v.id === selectedVariant.id)) {
          setSelectedVariant(null);
          setSpecOptions([]);
          setActiveSpec(null);
          setForm((prev) => ({ ...prev, variant: "" }));
        }
      })
      .catch(() => setVariants([]));
  }, [selectedModel, form.yr_mfr]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-retrieve specifications once model, variant, and year are chosen
  useEffect(() => {
    const yr = Number(form.yr_mfr);
    if (!selectedModel || !selectedVariant || !Number.isInteger(yr)) {
      setSpecOptions([]);
      setActiveSpec(null);
      return;
    }

    setSpecLoading(true);
    fetch(
      `${API_URL}/vehicles/specifications?model_id=${selectedModel.id}&variant_id=${selectedVariant.id}&year=${yr}`,
    )
      .then((res) => (res.ok ? res.json() : { specifications: [] }))
      .then((data) => {
        const specs = data.specifications || [];
        setSpecOptions(specs);
        if (specs.length > 0) {
          applySpecification(specs[0]);
        } else {
          setActiveSpec(null);
        }
      })
      .catch(() => {
        setSpecOptions([]);
        setActiveSpec(null);
      })
      .finally(() => setSpecLoading(false));
  }, [selectedModel, selectedVariant, form.yr_mfr]);

  function applySpecification(spec) {
    setActiveSpec(spec);
    setForm((prev) => ({
      ...prev,
      fuel_type: spec.fuel_type || prev.fuel_type,
      transmission: spec.transmission || prev.transmission,
      body_type: spec.body_type || prev.body_type,
    }));
    setErrors((prev) => ({
      ...prev,
      fuel_type: undefined,
      transmission: undefined,
      body_type: undefined,
    }));
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  const searchVehicles = useCallback(async (query) => {
    const res = await fetch(`${API_URL}/vehicles/search?q=${encodeURIComponent(query)}&limit=15`);
    if (!res.ok) throw new Error("Vehicle search failed.");
    const data = await res.json();
    return data.results || [];
  }, []);

  const searchListedCities = useCallback(async (query) => {
    const res = await fetch(
      `${API_URL}/locations/cities?search=${encodeURIComponent(query)}&listed_only=true&limit=20`,
    );
    if (!res.ok) throw new Error("City search failed.");
    const data = await res.json();
    return data.cities || [];
  }, []);

  const searchRegisteredCities = useCallback(async (query) => {
    const res = await fetch(
      `${API_URL}/locations/cities?search=${encodeURIComponent(query)}&limit=25`,
    );
    if (!res.ok) throw new Error("Registered city search failed.");
    const data = await res.json();
    return data.cities || [];
  }, []);

  const searchPincodes = useCallback(async (query) => {
    const res = await fetch(
      `${API_URL}/locations/pincodes?search=${encodeURIComponent(query)}&limit=15`,
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || "PIN code search failed.");
    }
    const data = await res.json();
    return data.results || [];
  }, []);

  function handleVehicleSearchSelect(item) {
    setSelectedBrand({ id: item.brand_id, name: item.brand_name, ml_value: item.brand_ml_value });
    setSelectedModel({
      id: item.model_id,
      name: item.model_name,
      car_name: item.car_name,
      ml_value: item.model_ml_value,
    });
    setSelectedVariant(null);
    setSpecOptions([]);
    setActiveSpec(null);
    setForm((prev) => ({
      ...prev,
      make: item.brand_ml_value,
      model: item.model_ml_value,
      car_name: item.car_name,
      variant: "",
      yr_mfr:
        item.max_year && Number(prev.yr_mfr) > item.max_year
          ? String(Math.min(item.max_year, options.reference_year))
          : item.min_year && Number(prev.yr_mfr) < item.min_year
            ? String(item.min_year)
            : prev.yr_mfr,
    }));
    setErrors((prev) => ({ ...prev, make: undefined, model: undefined, car_name: undefined }));
  }

  function handleBrandSelect(event) {
    const brandId = Number(event.target.value);
    const brand = brands.find((b) => b.id === brandId) || null;
    setSelectedBrand(brand);
    setSelectedModel(null);
    setSelectedVariant(null);
    setSpecOptions([]);
    setActiveSpec(null);
    setForm((prev) => ({
      ...prev,
      make: brand ? brand.ml_value : "",
      model: "",
      car_name: "",
      variant: "",
    }));
  }

  function handleModelSelect(event) {
    const modelId = Number(event.target.value);
    const model = models.find((m) => m.id === modelId) || null;
    setSelectedModel(model);
    setSelectedVariant(null);
    setSpecOptions([]);
    setActiveSpec(null);
    setForm((prev) => ({
      ...prev,
      model: model ? model.ml_value : "",
      car_name: model ? model.car_name : "",
      variant: "",
    }));
  }

  function handleVariantSelect(event) {
    const variantId = Number(event.target.value);
    const variant = variants.find((v) => v.id === variantId) || null;
    setSelectedVariant(variant);
    setForm((prev) => ({ ...prev, variant: variant ? variant.ml_value : "" }));
    setErrors((prev) => ({ ...prev, variant: undefined }));
  }

  function validateStep(step) {
    const nextErrors = {};
    if (step === 1) {
      ["make", "model", "variant", "car_name"].forEach((field) => {
        if (!String(form[field] || "").trim()) nextErrors[field] = "This field is required.";
      });
      const year = Number(form.yr_mfr);
      if (!Number.isInteger(year) || year < options.years.minimum || year > options.reference_year) {
        nextErrors.yr_mfr = `Enter a year between ${options.years.minimum} and ${options.reference_year}.`;
      }
    }
    if (step === 2) {
      ["fuel_type", "body_type", "transmission", "total_owners"].forEach((field) => {
        if (!String(form[field] || "").trim()) nextErrors[field] = "This field is required.";
      });
      const kilometers = Number(form.kms_run);
      if (!Number.isInteger(kilometers) || kilometers < 0 || String(form.kms_run).trim() === "") {
        nextErrors.kms_run = "Kilometers driven must be a non-negative whole number.";
      }
      const owners = Number(form.total_owners);
      if (!Number.isInteger(owners) || owners < 1) {
        nextErrors.total_owners = "Total owners must be at least 1.";
      }
    }
    if (step === 3) {
      ["city", "registered_city", "registered_state"].forEach((field) => {
        if (!String(form[field] || "").trim()) nextErrors[field] = "This field is required.";
      });
    }
    if (step === 4) {
      if (!String(form.car_rating || "").trim()) nextErrors.car_rating = "This field is required.";
    }
    return nextErrors;
  }

  function handleNext() {
    const stepErrors = validateStep(currentStep);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setCurrentStep((prev) => prev + 1);
    if (topRef.current) topRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleBack() {
    setCurrentStep((prev) => prev - 1);
    if (topRef.current) topRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSubmit() {
    const stepErrors = { ...validateStep(1), ...validateStep(2), ...validateStep(3), ...validateStep(4) };
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }

    // IMPORTANT: Send ONLY the exact 18 ML-compatible text/numeric fields.
    // Never send database IDs, color, engine specs, district, or PIN code.
    onSubmit({
      car_name: form.car_name,
      make: form.make,
      model: form.model,
      variant: form.variant,
      yr_mfr: Number(form.yr_mfr),
      kms_run: Number(form.kms_run),
      fuel_type: form.fuel_type,
      body_type: form.body_type,
      transmission: form.transmission,
      city: form.city,
      registered_city: form.registered_city,
      registered_state: form.registered_state,
      total_owners: Number(form.total_owners),
      car_rating: form.car_rating,
      warranty_avail: Number(form.warranty_avail),
      assured_buy: Number(form.assured_buy),
      is_hot: Number(form.is_hot),
      reserved: Number(form.reserved),
    });
  }

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Smart Vehicle Selection</h3>
            <p className="step-hint">
              Search by model (e.g. <strong>Swift</strong>) or choose Brand → Model → Year → Variant.
              Verified specifications autofill automatically from the database.
            </p>

            <div className="autofill-search-row">
              <AutocompleteSelect
                id="vehicle-search"
                label="Quick Search Car Model"
                placeholder="Type model name, e.g. Swift, Creta, Nexon..."
                valueLabel={selectedModel ? `${selectedBrand?.name || ""} ${selectedModel.name}`.trim() : ""}
                fetchSuggestions={searchVehicles}
                getOptionKey={(item) => item.model_id}
                renderOption={(item) => (
                  <>
                    <strong>
                      {item.brand_name} {item.model_name}
                    </strong>
                    <span>
                      Years: {item.min_year}–{item.max_year}
                    </span>
                  </>
                )}
                onSelect={handleVehicleSearchSelect}
                onClear={() => {
                  setSelectedBrand(null);
                  setSelectedModel(null);
                  setSelectedVariant(null);
                  setSpecOptions([]);
                  setActiveSpec(null);
                  setForm((prev) => ({ ...prev, make: "", model: "", car_name: "", variant: "" }));
                }}
              />
            </div>

            <div className="form-grid" style={{ marginTop: "14px" }}>
              <label className="field" htmlFor="brand-select">
                <span>Brand</span>
                <select
                  id="brand-select"
                  value={selectedBrand?.id || ""}
                  onChange={handleBrandSelect}
                  aria-invalid={Boolean(errors.make)}
                >
                  <option value="">Select Brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                {errors.make && <small>{errors.make}</small>}
              </label>

              <label className="field" htmlFor="model-select">
                <span>Model</span>
                <select
                  id="model-select"
                  value={selectedModel?.id || ""}
                  onChange={handleModelSelect}
                  disabled={!selectedBrand}
                  aria-invalid={Boolean(errors.model)}
                >
                  <option value="">Select Model</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                {errors.model && <small>{errors.model}</small>}
              </label>

              {availableYears.length > 0 ? (
                <SelectField
                  label="Manufacturing Year"
                  name="yr_mfr"
                  value={form.yr_mfr}
                  values={availableYears
                    .filter((y) => y <= options.reference_year)
                    .map((y) => ({ value: String(y), label: String(y) }))}
                  onChange={handleChange}
                  error={errors.yr_mfr}
                />
              ) : (
                <NumberField
                  label="Manufacturing Year"
                  name="yr_mfr"
                  value={form.yr_mfr}
                  min={options.years.minimum}
                  max={options.reference_year}
                  onChange={handleChange}
                  error={errors.yr_mfr}
                />
              )}

              <label className="field" htmlFor="variant-select">
                <span>Variant (Year-Compatible)</span>
                <select
                  id="variant-select"
                  value={selectedVariant?.id || ""}
                  onChange={handleVariantSelect}
                  disabled={!selectedModel || variants.length === 0}
                  aria-invalid={Boolean(errors.variant)}
                >
                  <option value="">
                    {selectedModel && variants.length === 0
                      ? "No variants for this year"
                      : "Select Variant"}
                  </option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                {errors.variant && <small>{errors.variant}</small>}
              </label>
            </div>

            {specLoading && <p className="autofill-note">Retrieving specifications…</p>}

            {!specLoading && specOptions.length > 1 && (
              <div className="autofill-card" style={{ marginTop: "16px" }}>
                <h4>Multiple configurations found — choose yours</h4>
                <div className="spec-choice-list">
                  {specOptions.map((spec) => (
                    <button
                      key={spec.id}
                      type="button"
                      className={`spec-choice-btn ${activeSpec?.id === spec.id ? "active" : ""}`}
                      onClick={() => applySpecification(spec)}
                    >
                      {spec.display.fuel_type} · {spec.display.transmission} · {spec.display.body_type}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSpec && (
              <div className="autofill-card" style={{ marginTop: "16px" }}>
                <h4>Retrieved Technical Specifications (Confirm)</h4>
                <div className="spec-summary-grid">
                  <div>
                    <span>Brand</span>
                    <strong>{selectedBrand?.name || form.make}</strong>
                  </div>
                  <div>
                    <span>Full Model</span>
                    <strong>{form.car_name.toUpperCase()}</strong>
                  </div>
                  <div>
                    <span>Fuel Type</span>
                    <strong>{activeSpec.display.fuel_type}</strong>
                  </div>
                  <div>
                    <span>Transmission</span>
                    <strong>{activeSpec.display.transmission}</strong>
                  </div>
                  <div>
                    <span>Body Type</span>
                    <strong>{activeSpec.display.body_type}</strong>
                  </div>
                  <div>
                    <span>Engine Type</span>
                    <strong>{activeSpec.display.engine_type}</strong>
                  </div>
                  <div>
                    <span>Engine Capacity</span>
                    <strong>{activeSpec.display.engine_cc}</strong>
                  </div>
                  <div>
                    <span>Cylinders</span>
                    <strong>{activeSpec.display.cylinders}</strong>
                  </div>
                  <div>
                    <span>Seating Capacity</span>
                    <strong>{activeSpec.display.seating_capacity}</strong>
                  </div>
                </div>
                <p className="autofill-source">
                  Source: {activeSpec.source} · Unimported attributes show &ldquo;Not available&rdquo; (never fabricated).
                </p>
              </div>
            )}
          </div>
        );

      case 2:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Usage &amp; Specifications</h3>
            <p className="step-hint">
              Enter your car&apos;s manual details (kilometers, color, owners). Auto-filled specs can still be corrected if missing or different.
            </p>
            <div className="form-grid">
              <NumberField
                label="Kilometers Driven"
                name="kms_run"
                value={form.kms_run}
                min="0"
                max="5000000"
                step="1000"
                placeholder="e.g. 35000"
                unit="km"
                onChange={handleChange}
                error={errors.kms_run}
              />
              <label className="field" htmlFor="color">
                <span>Color (Optional, not used by ML model)</span>
                <input
                  id="color"
                  name="color"
                  type="text"
                  value={form.color}
                  placeholder="e.g. White"
                  onChange={handleChange}
                />
              </label>
              <SelectField
                label="Total Owners"
                name="total_owners"
                value={form.total_owners}
                values={options.total_owners.map((n) => ({
                  value: String(n),
                  label: `${n} Owner${n > 1 ? "s" : ""}`,
                }))}
                onChange={handleChange}
                error={errors.total_owners}
              />
              <SelectField
                label="Fuel Type"
                name="fuel_type"
                value={form.fuel_type}
                values={options.fuel_type}
                onChange={handleChange}
                error={errors.fuel_type}
              />
              <SelectField
                label="Body Type"
                name="body_type"
                value={form.body_type}
                values={options.body_type}
                onChange={handleChange}
                error={errors.body_type}
              />
              <SelectField
                label="Transmission"
                name="transmission"
                value={form.transmission}
                values={options.transmission}
                onChange={handleChange}
                error={errors.transmission}
              />
            </div>
          </div>
        );

      case 3:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Indian Location Autofill</h3>
            <p className="step-hint">
              Search and select the Listed City and Registered City. State and district are retrieved automatically from the location database.
            </p>
            <div className="form-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              <AutocompleteSelect
                id="listed-city-search"
                label="Listed City"
                placeholder="e.g. Ahmedabad, Mumbai, Pune..."
                valueLabel={listedLocation ? `${listedLocation.name} (${listedLocation.state_name})` : form.city}
                fetchSuggestions={searchListedCities}
                getOptionKey={(item) => item.id}
                renderOption={(item) => (
                  <>
                    <strong>{item.name}</strong>
                    <span>
                      {item.state_name} · District: {item.district_display}
                    </span>
                  </>
                )}
                onSelect={(item) => {
                  setListedLocation(item);
                  setForm((prev) => ({ ...prev, city: item.ml_value }));
                  setErrors((prev) => ({ ...prev, city: undefined }));
                }}
                onClear={() => {
                  setListedLocation(null);
                  setForm((prev) => ({ ...prev, city: "" }));
                }}
                error={errors.city}
              />

              <AutocompleteSelect
                id="registered-city-search"
                label="Registered City"
                placeholder="e.g. Surat, Chandigarh, Ahmedabad..."
                valueLabel={
                  registeredLocation
                    ? `${registeredLocation.name} (${registeredLocation.state_name})`
                    : form.registered_city
                }
                fetchSuggestions={searchRegisteredCities}
                getOptionKey={(item) => item.id}
                renderOption={(item) => (
                  <>
                    <strong>{item.name}</strong>
                    <span>
                      {item.state_name} · District: {item.district_display}
                    </span>
                  </>
                )}
                onSelect={(item) => {
                  setRegisteredLocation(item);
                  setForm((prev) => ({
                    ...prev,
                    registered_city: item.ml_value,
                    registered_state: item.state_ml_value,
                  }));
                  setErrors((prev) => ({
                    ...prev,
                    registered_city: undefined,
                    registered_state: undefined,
                  }));
                }}
                onClear={() => {
                  setRegisteredLocation(null);
                  setForm((prev) => ({ ...prev, registered_city: "", registered_state: "" }));
                }}
                error={errors.registered_city}
              />
            </div>

            <div className="autofill-card" style={{ marginTop: "16px" }}>
              <h4>Retrieved Location Details (Read-Only)</h4>
              <div className="spec-summary-grid">
                <div>
                  <span>Listed City State</span>
                  <strong>{listedLocation?.state_name || "Not selected"}</strong>
                </div>
                <div>
                  <span>Listed District</span>
                  <strong>{listedLocation?.district_display || "Not available"}</strong>
                </div>
                <div>
                  <span>Registered State</span>
                  <strong>{registeredLocation?.state_name || form.registered_state || "Not selected"}</strong>
                </div>
                <div>
                  <span>Registered District</span>
                  <strong>{registeredLocation?.district_display || "Not available"}</strong>
                </div>
              </div>
              {errors.registered_state && (
                <small style={{ color: "#bd3242" }}>{errors.registered_state}</small>
              )}
            </div>

            <div style={{ marginTop: "16px" }}>
              <AutocompleteSelect
                id="pincode-search"
                label="Optional PIN Code Lookup (India Post)"
                placeholder="Enter 2–6 digits, e.g. 380001"
                valueLabel={pincodeMatch ? `${pincodeMatch.pincode} (${pincodeMatch.state_name})` : ""}
                minChars={2}
                fetchSuggestions={searchPincodes}
                getOptionKey={(item) => item.id}
                renderOption={(item) => (
                  <>
                    <strong>{item.pincode}</strong>
                    <span>
                      {item.district_display}, {item.state_name} ({item.post_offices.length} offices)
                    </span>
                  </>
                )}
                onSelect={(item) => setPincodeMatch(item)}
                onClear={() => setPincodeMatch(null)}
              />
              {pincodeMatch && (
                <p className="autofill-note">
                  PIN {pincodeMatch.pincode}: {pincodeMatch.district_display}, {pincodeMatch.state_name} — Post offices:{" "}
                  {pincodeMatch.post_offices.map((o) => o.office_name).join(", ")}
                </p>
              )}
            </div>
          </div>
        );

      case 4:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Condition &amp; Features</h3>
            <div className="form-grid">
              <SelectField
                label="Car Rating"
                name="car_rating"
                value={form.car_rating}
                values={options.car_rating}
                onChange={handleChange}
                error={errors.car_rating}
              />
              <ToggleField
                label="Warranty Available"
                name="warranty_avail"
                value={form.warranty_avail}
                onChange={handleChange}
              />
              <ToggleField
                label="Assured Buy"
                name="assured_buy"
                value={form.assured_buy}
                onChange={handleChange}
              />
              <ToggleField
                label="Hot Listing"
                name="is_hot"
                value={form.is_hot}
                onChange={handleChange}
              />
              <ToggleField
                label="Reserved"
                name="reserved"
                value={form.reserved}
                onChange={handleChange}
              />
            </div>
          </div>
        );

      case 5:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Review Your Car</h3>
            <div className="review-section">
              <div className="review-card">
                <h4>🚗 VEHICLE</h4>
                <p>
                  {selectedBrand?.name || form.make} · {form.car_name.toUpperCase()} ({form.variant.toUpperCase()})
                </p>
                <p>
                  <span className="review-label">Year:</span> {form.yr_mfr}
                  {form.color ? (
                    <>
                      {" "}
                      · <span className="review-label">Color:</span> {form.color}
                    </>
                  ) : null}
                </p>
              </div>
              <div className="review-card">
                <h4>✦ USAGE &amp; SPECS</h4>
                <p>
                  {form.kms_run} km • {form.fuel_type} • {form.transmission} • {form.body_type}
                </p>
                <p>
                  <span className="review-label">Owners:</span> {form.total_owners}
                </p>
              </div>
              <div className="review-card">
                <h4>📍 LOCATION</h4>
                <p>
                  <span className="review-label">Listing City:</span>{" "}
                  {listedLocation ? `${listedLocation.name}, ${listedLocation.state_name}` : form.city}
                </p>
                <p>
                  <span className="review-label">Registered:</span>{" "}
                  {registeredLocation
                    ? `${registeredLocation.name}, ${registeredLocation.state_name}`
                    : `${form.registered_city}, ${form.registered_state}`}
                </p>
              </div>
              <div className="review-card">
                <h4>🛡 CONDITION</h4>
                <p>
                  <span className="review-label">Rating:</span> {form.car_rating}
                </p>
                <p>
                  <span className="review-label">Features:</span>{" "}
                  {form.warranty_avail === "1" ? "Warranty • " : ""}
                  {form.assured_buy === "1" ? "Assured Buy • " : ""}
                  {form.is_hot === "1" ? "Hot Listing • " : ""}
                  {form.reserved === "1" ? "Reserved" : ""}
                  {form.warranty_avail === "0" &&
                  form.assured_buy === "0" &&
                  form.is_hot === "0" &&
                  form.reserved === "0"
                    ? "None"
                    : ""}
                </p>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div ref={topRef}>
      <ProgressIndicator currentStep={currentStep} steps={steps} />
      <fieldset disabled={isSubmitting}>{renderStep()}</fieldset>
      <div className="wizard-nav">
        {currentStep > 1 && (
          <button
            type="button"
            className="btn-nav btn-back"
            onClick={handleBack}
            disabled={isSubmitting}
          >
            {currentStep === 5 ? "← Edit Details" : "← Back"}
          </button>
        )}
        {currentStep < 5 ? (
          <button type="button" className="btn-nav btn-next" onClick={handleNext}>
            Continue →
          </button>
        ) : (
          <button
            type="button"
            className="btn-nav btn-next"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="button-spinner" /> Predicting…
              </>
            ) : (
              "🔮 Predict Car Price"
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export default PredictionForm;
