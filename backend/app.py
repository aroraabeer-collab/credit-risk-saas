"""
Flask API for the credit risk ensemble model.

POST /predict  → returns decision, probability, risk tier, and SHAP top features.
GET  /health  → liveness probe.
"""
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import shap
from flask import Flask, jsonify, request
from flask_cors import CORS

# Class must be in scope for joblib to unpickle correctly
from model_class import EnsembleCreditModel  # noqa: F401

# ─────────────────────────────────────────────────────────────────
# Load model once at startup
# ─────────────────────────────────────────────────────────────────
MODEL_PATH = Path(__file__).resolve().parent / "credit_ensemble.pkl"
if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Model not found at {MODEL_PATH}. Bundle credit_ensemble.pkl into backend/."
    )

print(f"Loading model from {MODEL_PATH}...")
model: EnsembleCreditModel = joblib.load(MODEL_PATH)
FEATURE_NAMES = list(model.feature_names)
explainer = shap.TreeExplainer(model.xgb_model)
print(f"Model loaded — features: {FEATURE_NAMES}")
print(f"XGBoost weight: {model.xgb_weight:.2f} | KNN weight: {1 - model.xgb_weight:.2f}")

# ─────────────────────────────────────────────────────────────────
# Flask app
# ─────────────────────────────────────────────────────────────────
app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": ["http://localhost:3000", "http://127.0.0.1:3000"]}})


def risk_tier(p: float) -> str:
    if p < 0.15:
        return "LOW"
    if p < 0.30:
        return "MEDIUM"
    if p < 0.50:
        return "HIGH"
    return "VERY HIGH"


def to_feature_row(payload: dict) -> pd.DataFrame:
    """Convert API payload (with home_ownership as string) into the 12-col DataFrame the model expects."""
    home = (payload.get("home_ownership") or "MORTGAGE").upper()
    row = {
        "loan_amnt":            float(payload["loan_amnt"]),
        "term":                 float(payload["term"]),
        "annual_inc":           float(payload["annual_inc"]),
        "dti":                  float(payload["dti"]),
        "open_acc":             float(payload["open_acc"]),
        "pub_rec":              float(payload["pub_rec"]),
        "revol_util":           float(payload["revol_util"]),
        "bc_open_to_buy":       float(payload["bc_open_to_buy"]),
        "bc_util":              float(payload["bc_util"]),
        "pub_rec_bankruptcies": float(payload["pub_rec_bankruptcies"]),
        "home_ownership_OWN":   1.0 if home == "OWN" else 0.0,
        "home_ownership_RENT":  1.0 if home == "RENT" else 0.0,
    }
    return pd.DataFrame([row], columns=FEATURE_NAMES, dtype=float)


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "features": FEATURE_NAMES, "xgb_weight": model.xgb_weight})


@app.route("/predict", methods=["POST"])
def predict():
    try:
        payload = request.get_json(force=True) or {}
        row = to_feature_row(payload)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid payload: {e}"}), 400

    # Combined ensemble probability (already uses adaptive weighting + calibration internally)
    p_bad = float(model.predict_proba(row)[0])

    # Calibrated component probabilities (what the ensemble actually blends)
    xgb_arr, knn_arr = model.component_proba(row)
    xgb_p = float(xgb_arr[0])
    knn_p = float(knn_arr[0])

    # Outlier-aware weighting info
    scaled = model.scaler.transform(row)
    outlier_score    = float(model.outlier_score(scaled)[0])
    xgb_weight_used  = float(model.adaptive_weight(scaled)[0])
    is_outlier       = outlier_score > 0

    # SHAP on the XGBoost component (KNN has no native SHAP)
    shap_vals = explainer.shap_values(row)[0]
    shap_top = sorted(
        (
            {
                "feature":   FEATURE_NAMES[i],
                "value":     float(row.iloc[0, i]),
                "impact":    float(shap_vals[i]),
                "direction": "increases_risk" if shap_vals[i] > 0 else "decreases_risk",
            }
            for i in range(len(FEATURE_NAMES))
        ),
        key=lambda d: abs(d["impact"]),
        reverse=True,
    )[:10]

    decision = "REJECT" if p_bad >= 0.5 else "APPROVE"

    return jsonify({
        "probability": round(p_bad, 4),
        "decision":    decision,
        "risk_tier":   risk_tier(p_bad),
        "components": {
            "xgb_proba":       round(xgb_p, 4),
            "knn_proba":       round(knn_p, 4),
            "xgb_weight":      round(float(model.xgb_weight), 2),       # base weight
            "xgb_weight_used": round(xgb_weight_used, 3),                # effective weight after adaptation
        },
        "outlier": {
            "is_outlier":   is_outlier,
            "score":        round(outlier_score, 3),
        },
        "shap_top": shap_top,
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=False)
