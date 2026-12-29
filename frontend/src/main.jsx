import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import App from "./App";
import LandingPage from "./components/LandingPage";
import DepreciationPage from "./components/DepreciationPage";
import "./App.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/predict" element={<App />} />
        <Route path="/depreciation" element={<DepreciationPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

