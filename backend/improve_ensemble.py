"""
Improve the saved ensemble (`credit_ensemble.pkl`) in three ways:

  1. **Probability calibration** (isotonic regression on validation predictions).
     XGBoost is naturally over-confident (saying 80% when the empirical rate is 65%);
     KNN with uniform weights is closer to the empirical rate already. After
     calibration both models sit on the same probability scale, which dramatically
     reduces "numerical disagreement" between models that actually agree on
     who's risky.

  2. **Re-tune the base XGBoost weight** on the calibrated probabilities so the
     ensemble uses the optimal blend for the new (calibrated) inputs.

  3. **Outlier threshold** from training nearest-neighbor distances → adaptive
     weighting kicks in for borrowers in sparse regions of feature space.

Reports: AUC, accuracy, F1, and the **average XGBoost↔KNN gap** before vs after
calibration so we can confirm the disagreement actually shrank.
"""
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import roc_auc_score, accuracy_score, f1_score

sys.path.insert(0, str(Path(__file__).resolve().parent))
from model_class import EnsembleCreditModel, ClippedKNN  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent.parent
PKL  = ROOT / "credit_ensemble.pkl"

print(f"Loading ensemble from {PKL}...")
model: EnsembleCreditModel = joblib.load(PKL)

OLD_W = float(model.xgb_weight)
print(f"Current base weight: xgb={OLD_W:.2f}, knn={1 - OLD_W:.2f}")

# Reset any prior calibrators so we re-fit fresh on current data
model.xgb_calibrator = None
model.knn_calibrator = None

# ─────────────────────────────────────────────────────────────
# Load splits
# ─────────────────────────────────────────────────────────────
train = pd.read_parquet(ROOT / "credit_data_train.parquet")
val   = pd.read_parquet(ROOT / "credit_data_val.parquet")
test  = pd.read_parquet(ROOT / "credit_data_test.parquet")

FEATURE_NAMES = list(model.feature_names)
X_val,  y_val  = val[FEATURE_NAMES],  val["default"]
X_test, y_test = test[FEATURE_NAMES], test["default"]
X_train_s = model.scaler.transform(train[FEATURE_NAMES])
X_val_s   = model.scaler.transform(X_val)
X_test_s  = model.scaler.transform(X_test)

# ─────────────────────────────────────────────────────────────
# Uncalibrated component probabilities
# ─────────────────────────────────────────────────────────────
xgb_p_val_raw = model.xgb_model.predict_proba(X_val)[:, 1]
knn_p_val_raw = model.knn_model.predict_proba(X_val_s)[:, 1]
xgb_p_test_raw = model.xgb_model.predict_proba(X_test)[:, 1]
knn_p_test_raw = model.knn_model.predict_proba(X_test_s)[:, 1]

old_gap_test = np.abs(xgb_p_test_raw - knn_p_test_raw)
print(f"\nBEFORE calibration — XGBoost↔KNN gap on test:")
print(f"  mean={old_gap_test.mean():.3f}, median={np.median(old_gap_test):.3f}, "
      f"95%={np.percentile(old_gap_test, 95):.3f}")
print(f"  Borrowers with gap > 30%: {(old_gap_test > 0.30).mean() * 100:.1f}%")
print(f"  Borrowers with gap > 40%: {(old_gap_test > 0.40).mean() * 100:.1f}%")

# ─────────────────────────────────────────────────────────────
# Step 1 — Fit isotonic calibrators on validation set
# ─────────────────────────────────────────────────────────────
print("\n=== Step 1: Fitting isotonic calibrators on validation set ===")
xgb_cal = IsotonicRegression(out_of_bounds="clip", y_min=0.0, y_max=1.0)
xgb_cal.fit(xgb_p_val_raw, y_val)
knn_cal = IsotonicRegression(out_of_bounds="clip", y_min=0.0, y_max=1.0)
knn_cal.fit(knn_p_val_raw, y_val)
model.xgb_calibrator = xgb_cal
model.knn_calibrator = knn_cal
print("  XGBoost calibrator fit.")
print("  KNN     calibrator fit.")

# Calibrated component probabilities
xgb_p_val  = xgb_cal.predict(xgb_p_val_raw)
knn_p_val  = knn_cal.predict(knn_p_val_raw)
xgb_p_test = xgb_cal.predict(xgb_p_test_raw)
knn_p_test = knn_cal.predict(knn_p_test_raw)

new_gap_test = np.abs(xgb_p_test - knn_p_test)
print(f"\nAFTER calibration — XGBoost↔KNN gap on test:")
print(f"  mean={new_gap_test.mean():.3f}, median={np.median(new_gap_test):.3f}, "
      f"95%={np.percentile(new_gap_test, 95):.3f}")
print(f"  Borrowers with gap > 30%: {(new_gap_test > 0.30).mean() * 100:.1f}%")
print(f"  Borrowers with gap > 40%: {(new_gap_test > 0.40).mean() * 100:.1f}%")
print(f"  Δ mean gap: {(new_gap_test.mean() - old_gap_test.mean())*100:+.1f} pts")

# ─────────────────────────────────────────────────────────────
# Step 2 — Re-tune base weight on calibrated val predictions
# ─────────────────────────────────────────────────────────────
print("\n=== Step 2: Re-tuning base xgb_weight on CALIBRATED validation ===")
weights = np.linspace(0.0, 1.0, 21)
val_aucs = [roc_auc_score(y_val, w * xgb_p_val + (1 - w) * knn_p_val) for w in weights]
best_idx = int(np.argmax(val_aucs))
NEW_W = float(weights[best_idx])
print(f"Best base weight: xgb={NEW_W:.2f}, knn={1 - NEW_W:.2f}  "
      f"(val AUC={val_aucs[best_idx]:.4f})")
model.xgb_weight = NEW_W

# ─────────────────────────────────────────────────────────────
# Step 3 — Outlier threshold
# ─────────────────────────────────────────────────────────────
print("\n=== Step 3: Outlier threshold ===")
knn_underlying = model.knn_model.base if hasattr(model.knn_model, "base") else model.knn_model
dists, _ = knn_underlying.kneighbors(X_train_s, n_neighbors=2)
nn_dist_train = dists[:, 1]
model.outlier_threshold = float(np.percentile(nn_dist_train, 95))
print(f"Training NN distance 95-percentile: {model.outlier_threshold:.4f}")

# ─────────────────────────────────────────────────────────────
# Step 4 — Test-set evaluation
# ─────────────────────────────────────────────────────────────
print("\n=== Step 4: Test-set evaluation ===")
def metrics(name, proba):
    pred = (proba >= 0.5).astype(int)
    print(f"  {name:<38s} AUC={roc_auc_score(y_test, proba):.4f}  "
          f"Acc={accuracy_score(y_test, pred):.4f}  "
          f"F1(default)={f1_score(y_test, pred):.4f}")

old_proba = OLD_W * xgb_p_test_raw + (1 - OLD_W) * knn_p_test_raw
metrics(f"Old ensemble (raw, w={OLD_W:.2f})", old_proba)

new_fixed = NEW_W * xgb_p_test + (1 - NEW_W) * knn_p_test
metrics(f"New calibrated (fixed w={NEW_W:.2f})", new_fixed)

new_adaptive = model.predict_proba(X_test)
metrics("New calibrated + adaptive       ", new_adaptive)

# Decision-disagreement check
old_disagree = ((xgb_p_test_raw >= 0.5) != (knn_p_test_raw >= 0.5)).mean()
new_disagree = ((xgb_p_test >= 0.5) != (knn_p_test >= 0.5)).mean()
print(f"\nDecision disagreement (one approves, one rejects):")
print(f"  Before calibration: {old_disagree * 100:.2f}% of test rows")
print(f"  After calibration:  {new_disagree * 100:.2f}% of test rows")

# ─────────────────────────────────────────────────────────────
# Save
# ─────────────────────────────────────────────────────────────
joblib.dump(model, PKL)
print(f"\nSaved updated ensemble to {PKL}")
print("Restart the Flask backend so it picks up the new model.")
