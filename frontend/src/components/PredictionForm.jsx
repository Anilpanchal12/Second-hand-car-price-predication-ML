import { useEffect, useMemo, useState, useRef } from "react";

const REQUIRED_TEXT_FIELDS = [
  "car_name", "make", "model", "variant", "fuel_type", "body_type",
  "transmission", "city", "registered_city", "registered_state", "car_rating"
];

function choose(options, preferred) {
  return options?.includes(preferred) ? preferred : options?.[0] || "";
}

function createInitialForm(options) {
  const make = choose(options.make, "maruti");
  const model = choose(options.models_by_make?.[make], "swift");

  return {
    car_name: choose(options.car_names_by_model?.[model], "maruti swift"),
    make,
    model,
    variant: choose(options.variants_by_model?.[model], "vxi"),
    yr_mfr: String(Math.min(2018, options.years.maximum)),
    kms_run: "",
    fuel_type: choose(options.fuel_type, "petrol"),
    body_type: choose(options.body_type, "hatchback"),
    transmission: choose(options.transmission, "manual"),
    city: choose(options.city, "noida"),
    registered_city: choose(options.registered_city, "noida"),
    registered_state: choose(options.registered_state, "uttar pradesh"),
    total_owners: "1",
    car_rating: choose(options.car_rating, "good"),
    warranty_avail: "1",
    assured_buy: "1",
    is_hot: "0",
    reserved: "0",
  };
}

function SelectField({ label, name, value, values, onChange, error, disabled = false }) {
  const errorId = `${name}-error`;
  return (
    <label className="field" htmlFor={name}>
      <span>{label}</span>
      <select
        id={name} name={name} value={value} onChange={onChange} disabled={disabled}
        aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
      >
        <option value="">Select {label}</option>
        {values.map((option) => (
          <option key={typeof option === "string" ? option : option.value} value={typeof option === "string" ? option : option.value}>
            {typeof option === "string" ? option : option.label}
          </option>
        ))}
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
          id={name} name={name} type="number" value={value} min={min} max={max} step={step}
          onChange={onChange} disabled={disabled} placeholder={placeholder}
          aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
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
      <div className="toggle-control" onClick={() => !disabled && onChange({ target: { name, value: value === "1" ? "0" : "1" } })}>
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
          <div key={s.id} className={`progress-step ${currentStep === s.id ? "active" : ""} ${currentStep > s.id ? "completed" : ""}`}>
            <div className="step-circle">{currentStep > s.id ? "✓" : s.id}</div>
            <div className="step-label">{s.title}</div>
          </div>
        ))}
      </div>
      <div className="progress-mobile">
        <div className="mobile-step-text">Step {currentStep} of {steps.length}</div>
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

  const steps = [
    { id: 1, title: "Vehicle", desc: "Vehicle details" },
    { id: 2, title: "Usage", desc: "Usage & Specifications" },
    { id: 3, title: "Location", desc: "Location & Registration" },
    { id: 4, title: "Condition", desc: "Condition & Features" },
    { id: 5, title: "Review", desc: "Review Your Car" }
  ];

  useEffect(() => {
    setForm(createInitialForm(options));
    setErrors({});
    setCurrentStep(1);
  }, [options]);

  const modelOptions = useMemo(() => options.models_by_make?.[form.make] || [], [form.make, options]);
  const variantOptions = useMemo(() => options.variants_by_model?.[form.model] || [], [form.model, options]);
  const carNameOptions = useMemo(() => options.car_names_by_model?.[form.model] || options.car_name || [], [form.model, options]);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === "make") { next.model = ""; next.variant = ""; next.car_name = ""; }
      if (name === "model") { next.variant = ""; next.car_name = ""; }
      return next;
    });
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  function validateStep(step) {
    const nextErrors = {};
    if (step === 1) {
      ["make", "model", "variant", "car_name"].forEach(field => {
        if (!String(form[field] || "").trim()) nextErrors[field] = "This field is required.";
      });
      const year = Number(form.yr_mfr);
      if (!Number.isInteger(year) || year < options.years.minimum || year > options.reference_year) {
        nextErrors.yr_mfr = `Enter a year between ${options.years.minimum} and ${options.reference_year}.`;
      }
    }
    if (step === 2) {
      ["fuel_type", "body_type", "transmission", "total_owners"].forEach(field => {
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
      ["city", "registered_city", "registered_state"].forEach(field => {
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
    const stepErrors = validateStep(4);
    if (Object.keys(stepErrors).length > 0) return;
    
    onSubmit({
      ...form,
      yr_mfr: Number(form.yr_mfr),
      kms_run: Number(form.kms_run),
      total_owners: Number(form.total_owners),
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
            <h3 className="section-title">Vehicle Details</h3>
            <div className="form-grid">
              <SelectField label="Make" name="make" value={form.make} values={options.make} onChange={handleChange} error={errors.make} />
              <SelectField label="Model" name="model" value={form.model} values={modelOptions} onChange={handleChange} error={errors.model} disabled={!form.make} />
              <SelectField label="Variant" name="variant" value={form.variant} values={variantOptions} onChange={handleChange} error={errors.variant} disabled={!form.model} />
              <SelectField label="Car Name" name="car_name" value={form.car_name} values={carNameOptions} onChange={handleChange} error={errors.car_name} disabled={!form.model} />
              <NumberField label="Manufacturing Year" name="yr_mfr" value={form.yr_mfr} min={options.years.minimum} max={options.reference_year} onChange={handleChange} error={errors.yr_mfr} />
            </div>
          </div>
        );
      case 2:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Usage & Specifications</h3>
            <div className="form-grid">
              <NumberField label="Kilometers Driven" name="kms_run" value={form.kms_run} min="0" max="5000000" step="1000" placeholder="e.g. 35000" unit="km" onChange={handleChange} error={errors.kms_run} />
              <SelectField label="Fuel Type" name="fuel_type" value={form.fuel_type} values={options.fuel_type} onChange={handleChange} error={errors.fuel_type} />
              <SelectField label="Body Type" name="body_type" value={form.body_type} values={options.body_type} onChange={handleChange} error={errors.body_type} />
              <SelectField label="Transmission" name="transmission" value={form.transmission} values={options.transmission} onChange={handleChange} error={errors.transmission} />
              <SelectField label="Total Owners" name="total_owners" value={form.total_owners} values={options.total_owners.map(n => ({value: String(n), label: `${n} Owner${n > 1 ? "s" : ""}`}))} onChange={handleChange} error={errors.total_owners} />
            </div>
          </div>
        );
      case 3:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Location & Registration</h3>
            <div className="form-grid">
              <SelectField label="Listing City" name="city" value={form.city} values={options.city} onChange={handleChange} error={errors.city} />
              <SelectField label="Registered City" name="registered_city" value={form.registered_city} values={options.registered_city} onChange={handleChange} error={errors.registered_city} />
              <SelectField label="Registered State" name="registered_state" value={form.registered_state} values={options.registered_state} onChange={handleChange} error={errors.registered_state} />
            </div>
          </div>
        );
      case 4:
        return (
          <div className="wizard-step">
            <h3 className="section-title">Condition & Features</h3>
            <div className="form-grid">
              <SelectField label="Car Rating" name="car_rating" value={form.car_rating} values={options.car_rating} onChange={handleChange} error={errors.car_rating} />
              <ToggleField label="Warranty Available" name="warranty_avail" value={form.warranty_avail} onChange={handleChange} />
              <ToggleField label="Assured Buy" name="assured_buy" value={form.assured_buy} onChange={handleChange} />
              <ToggleField label="Hot Listing" name="is_hot" value={form.is_hot} onChange={handleChange} />
              <ToggleField label="Reserved" name="reserved" value={form.reserved} onChange={handleChange} />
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
                <p>{form.car_name.toUpperCase()}</p>
                <p><span className="review-label">Year:</span> {form.yr_mfr}</p>
              </div>
              <div className="review-card">
                <h4>✦ USAGE & SPECS</h4>
                <p>{form.kms_run} km • {form.fuel_type} • {form.transmission} • {form.body_type}</p>
                <p><span className="review-label">Owners:</span> {form.total_owners}</p>
              </div>
              <div className="review-card">
                <h4>📍 LOCATION</h4>
                <p><span className="review-label">Listing City:</span> {form.city}</p>
                <p><span className="review-label">Registered:</span> {form.registered_city}, {form.registered_state}</p>
              </div>
              <div className="review-card">
                <h4>🛡 CONDITION</h4>
                <p><span className="review-label">Rating:</span> {form.car_rating}</p>
                <p>
                  <span className="review-label">Features:</span> 
                  {form.warranty_avail === "1" ? "Warranty • " : ""}
                  {form.assured_buy === "1" ? "Assured Buy • " : ""}
                  {form.is_hot === "1" ? "Hot Listing • " : ""}
                  {form.reserved === "1" ? "Reserved" : ""}
                  {form.warranty_avail === "0" && form.assured_buy === "0" && form.is_hot === "0" && form.reserved === "0" ? "None" : ""}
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
      <fieldset disabled={isSubmitting}>
        {renderStep()}
      </fieldset>
      <div className="wizard-nav">
        {currentStep > 1 && (
          <button type="button" className="btn-nav btn-back" onClick={handleBack} disabled={isSubmitting}>
            {currentStep === 5 ? "← Edit Details" : "← Back"}
          </button>
        )}
        {currentStep < 5 ? (
          <button type="button" className="btn-nav btn-next" onClick={handleNext}>
            Continue →
          </button>
        ) : (
          <button type="button" className="btn-nav btn-next" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? <><span className="button-spinner" /> Predicting…</> : "🔮 Predict Car Price"}
          </button>
        )}
      </div>
    </div>
  );
}

export default PredictionForm;
