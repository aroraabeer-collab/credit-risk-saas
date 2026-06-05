"""
Class definitions that joblib needs at unpickle time.

`EnsembleCreditModel` is the saved object stored in credit_ensemble.pkl.
`ClippedKNN` wraps a KNN classifier so its predictions can never hit 0% or
100% — KNN doesn't actually "know" how dense its training neighborhood is,
so a hard 0% / 100% claim is dishonest. Clipping keeps it within a calibrated
band.

The ensemble also performs **adaptive weighting**: when a borrower lands in a
sparse region of feature space (an outlier), XGBoost is trusted more because
trees generalize globally while KNN extrapolates poorly. See `predict_proba`.
"""
import numpy as np
import pandas as pd


class ClippedKNN:
    """Wrap a KNN classifier so predict_proba is clipped to [lo, hi]."""

    def __init__(self, base, lo=0.05, hi=0.95):
        self.base = base
        self.lo = lo
        self.hi = hi
        # Re-expose attributes the rest of the app reads
        self.n_neighbors = base.n_neighbors
        self.weights     = base.weights
        self.metric      = getattr(base, "metric", None)

    def predict_proba(self, X):
        p = self.base.predict_proba(X).copy()
        p[:, 1] = np.clip(p[:, 1], self.lo, self.hi)
        p[:, 0] = 1.0 - p[:, 1]
        return p

    def predict(self, X, threshold=0.5):
        return (self.predict_proba(X)[:, 1] >= threshold).astype(int)

    def kneighbors(self, X, n_neighbors=None):
        """Pass-through to the underlying KNN's kneighbors (used for outlier detection)."""
        return self.base.kneighbors(X, n_neighbors=n_neighbors)


class EnsembleCreditModel:
    """Soft-voting ensemble of XGBoost + KNN with adaptive weighting.

    Attributes:
        xgb_model:           trained XGBoost classifier
        knn_model:           ClippedKNN (or raw KNeighborsClassifier — legacy)
        scaler:              StandardScaler fit on training data
        feature_names:       12 expected column names in canonical order
        xgb_weight:          base XGBoost weight for in-distribution borrowers
        outlier_threshold:   95th-percentile training nearest-neighbor distance.
                             None on legacy pickles — falls back to fixed weight.
        max_xgb_weight:      ceiling weight when input is a severe outlier (≤1.0)
    """

    def __init__(self, xgb_model, knn_model, scaler, feature_names,
                 xgb_weight=0.5, outlier_threshold=None, max_xgb_weight=0.85,
                 xgb_calibrator=None, knn_calibrator=None):
        self.xgb_model = xgb_model
        self.knn_model = knn_model
        self.scaler = scaler
        self.feature_names = feature_names
        self.xgb_weight = xgb_weight
        self.outlier_threshold = outlier_threshold
        self.max_xgb_weight = max_xgb_weight
        # Isotonic regression calibrators that map raw probabilities to
        # empirically-correct frequencies. Reduces numerical disagreement
        # between models that actually agree on the ranking.
        self.xgb_calibrator = xgb_calibrator
        self.knn_calibrator = knn_calibrator

    # ─────────────────────────────────────────────────────────────
    # Outlier detection
    # ─────────────────────────────────────────────────────────────
    def _knn_for_distance(self):
        """Get the underlying KNN object that exposes kneighbors()."""
        knn = self.knn_model
        return knn.base if hasattr(knn, "base") else knn

    def outlier_score(self, X_scaled):
        """Returns a per-row outlier score in [0, 1].

        0 = inside typical density (closer than 95% of training points have a neighbor)
        1 = severely out of distribution (>= 2x the 95th-percentile distance)
        """
        threshold = getattr(self, "outlier_threshold", None)
        if threshold is None or threshold <= 0:
            return np.zeros(len(X_scaled))
        knn = self._knn_for_distance()
        dist, _ = knn.kneighbors(X_scaled, n_neighbors=1)
        nn_dist = dist[:, 0]
        score = np.clip((nn_dist - threshold) / threshold, 0.0, 1.0)
        return score

    def adaptive_weight(self, X_scaled):
        """Per-row effective XGBoost weight, blended from base toward max by outlier score."""
        base = self.xgb_weight
        max_w = getattr(self, "max_xgb_weight", 0.85)
        return base + (max_w - base) * self.outlier_score(X_scaled)

    # ─────────────────────────────────────────────────────────────
    # Prediction
    # ─────────────────────────────────────────────────────────────
    def _calibrate(self, calibrator, p):
        """Apply an isotonic calibrator if present, otherwise pass through."""
        if calibrator is None:
            return p
        return np.clip(calibrator.predict(p), 0.0, 1.0)

    def predict_proba(self, X):
        X = X[self.feature_names]
        scaled = self.scaler.transform(X)

        xgb_p_raw = self.xgb_model.predict_proba(X)[:, 1]
        knn_raw = self.knn_model.predict_proba(scaled)
        knn_p_raw = knn_raw[:, 1] if knn_raw.ndim == 2 else knn_raw

        # Apply per-model calibration so the two probabilities sit on the
        # same empirical scale before they're blended.
        xgb_p = self._calibrate(getattr(self, "xgb_calibrator", None), xgb_p_raw)
        knn_p = self._calibrate(getattr(self, "knn_calibrator", None), knn_p_raw)

        w_xgb = self.adaptive_weight(scaled)
        return w_xgb * xgb_p + (1.0 - w_xgb) * knn_p

    def component_proba(self, X):
        """Return calibrated XGBoost and KNN probabilities separately (for the UI)."""
        X = X[self.feature_names]
        scaled = self.scaler.transform(X)
        xgb_p_raw = self.xgb_model.predict_proba(X)[:, 1]
        knn_raw = self.knn_model.predict_proba(scaled)
        knn_p_raw = knn_raw[:, 1] if knn_raw.ndim == 2 else knn_raw
        return (
            self._calibrate(getattr(self, "xgb_calibrator", None), xgb_p_raw),
            self._calibrate(getattr(self, "knn_calibrator", None), knn_p_raw),
        )

    def predict(self, X, threshold=0.5):
        return (self.predict_proba(X) >= threshold).astype(int)
