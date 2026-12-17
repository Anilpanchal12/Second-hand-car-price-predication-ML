function PredictionResult({ result }) {
  if (!result) {
    return (
      <section className="result-card result-empty" aria-label="Prediction result">
        <span className="result-car-icon">⌁</span>
        <h2>Your estimate will appear here</h2>
        <p>Complete the form and select Predict Car Price to see the estimated selling price.</p>
      </section>
    );
  }

  const formattedPrice = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: result.currency || "INR",
    maximumFractionDigits: 0,
  }).format(result.predicted_price);

  return (
    <section className="result-card result-ready" aria-label="Prediction result">
      <p className="eyebrow">ESTIMATED CAR PRICE</p>
      <h2>{formattedPrice}</h2>
      <p>Estimated selling price based on the information provided.</p>
    </section>
  );
}

export default PredictionResult;
