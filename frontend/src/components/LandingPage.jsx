import { useNavigate } from "react-router-dom";
import "./LandingPage.css";

const features = [
  {
    icon: "🤖",
    title: "ML-Powered Estimates",
    desc: "A trained Random Forest model analyses 1,643 features to predict your car'\''s fair market value.",
  },
  {
    icon: "⚡",
    title: "Instant Results",
    desc: "Get a price estimate in seconds — no sign-up, no wait, no hidden fees.",
  },
  {
    icon: "📊",
    title: "Data-Driven Accuracy",
    desc: "Trained on real second-hand car listings across India, covering makes, models, and cities.",
  },
  {
    icon: "🔒",
    title: "Private by Design",
    desc: "Your inputs are sent only to the local prediction API. Nothing is stored or shared.",
  },
];

const steps = [
  { num: "01", title: "Enter vehicle details", desc: "Fill in the make, model, year, mileage, fuel type, and listing location." },
  { num: "02", title: "Submit for valuation", desc: "Click Predict Price and the model processes your inputs instantly." },
  { num: "03", title: "Get your estimate", desc: "See the estimated resale value in INR — ready to inform your buying or selling decision." },
];

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="lp-shell">
      <nav className="lp-nav">
        <span className="lp-nav-brand">🚗 CarValuate</span>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <button className="lp-btn-ghost" style={{ padding: "8px 16px", fontSize: "0.88rem" }} onClick={() => navigate("/depreciation")}>
            Depreciation Analysis
          </button>
          <button className="lp-nav-cta" onClick={() => navigate("/predict")}>
            Try it free →
          </button>
        </div>
      </nav>

      <section className="lp-hero">
        <p className="lp-eyebrow">AI-POWERED VEHICLE VALUATION</p>
        <h1 className="lp-hero-title">
          Know the real worth of<br />
          <span className="lp-accent">any used car</span> — instantly.
        </h1>
        <p className="lp-hero-sub">
          Stop guessing. Our machine-learning model analyses mileage, age, location,
          and dozens of other signals to give you a reliable price estimate in seconds.
        </p>
        <div className="lp-hero-actions">
          <button className="lp-btn-primary" onClick={() => navigate("/predict")}>
            Get your free estimate →
          </button>
          <button className="lp-btn-ghost" onClick={() => navigate("/depreciation")}>
            Depreciation Analysis
          </button>
        </div>
        <p className="lp-hero-note">No account needed · Free forever · Results in &lt; 1 second</p>

        <div className="lp-preview-card">
          <div className="lp-preview-label">ESTIMATED RESALE VALUE</div>
          <div className="lp-preview-price">₹5,61,690</div>
          <div className="lp-preview-sub">Maruti Swift VXi · 2018 · 35,000 km · Petrol · Manual</div>
          <div className="lp-preview-bar">
            <div className="lp-preview-bar-fill" style={{ width: "68%" }} />
          </div>
          <div className="lp-preview-range">
            <span>₹4.8L</span><span className="lp-preview-range-label">Fair range</span><span>₹6.5L</span>
          </div>
        </div>
      </section>

      <section className="lp-features" aria-labelledby="features-heading">
        <p className="lp-eyebrow lp-center">WHY CARVALUATE</p>
        <h2 id="features-heading" className="lp-section-title lp-center">Built for confident decisions</h2>
        <div className="lp-feature-grid">
          {features.map((f) => (
            <div className="lp-feature-card" key={f.title}>
              <span className="lp-feature-icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-how" id="how-it-works" aria-labelledby="how-heading">
        <p className="lp-eyebrow lp-center">HOW IT WORKS</p>
        <h2 id="how-heading" className="lp-section-title lp-center">Three steps to your estimate</h2>
        <div className="lp-steps">
          {steps.map((s, i) => (
            <div className="lp-step" key={s.num}>
              <div className="lp-step-num">{s.num}</div>
              {i < steps.length - 1 && <div className="lp-step-connector" aria-hidden="true" />}
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-stats" aria-label="Key statistics">
        {[
          { value: "200", unit: "trees", label: "Random Forest depth" },
          { value: "1,643", unit: "features", label: "Transformed inputs" },
          { value: "21+", unit: "columns", label: "Raw input signals" },
          { value: "<1s", unit: "", label: "Time to prediction" },
        ].map((s) => (
          <div className="lp-stat" key={s.label}>
            <span className="lp-stat-value">{s.value}<small>{s.unit}</small></span>
            <span className="lp-stat-label">{s.label}</span>
          </div>
        ))}
      </section>

      <section className="lp-cta-band" aria-labelledby="cta-heading">
        <p className="lp-eyebrow lp-center" style={{ color: "#9bf0d8" }}>READY?</p>
        <h2 id="cta-heading" className="lp-cta-title">Find out what your car is worth today.</h2>
        <button className="lp-btn-primary lp-btn-lg" onClick={() => navigate("/predict")}>
          Try the predictor — it is free →
        </button>
      </section>

      <footer className="lp-footer">
        <span>🚗 CarValuate</span>
        <span>Powered by scikit-learn · FastAPI · React</span>
        <span>© {new Date().getFullYear()}</span>
      </footer>
    </div>
  );
}
