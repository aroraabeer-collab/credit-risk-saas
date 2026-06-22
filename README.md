# Credit Risk Check — Full-Stack SaaS

A standalone web app that scores a borrower's credit risk using a trained
ensemble model and explains the decision with SHAP.

```
┌────────────────────┐         POST /predict          ┌────────────────────────┐
│   Next.js (3000)   │  ────────────────────────────► │   Flask (5001)         │
│   Form + UI        │  ◄──────────────────────────── │   credit_ensemble.pkl  │
│                    │     JSON response w/ SHAP      │   + SHAP TreeExplainer │
└────────────────────┘                                 └────────────────────────┘
```

## About the Model

The credit risk model is a two-model ensemble that decides whether a loan
applicant is likely to default. **XGBoost** (a forest of decision trees) learns
rules like "high DTI + high utilization + 60-month term = risky" from 57,765
historical loans, while **KNN (k=21)** looks up the 21 most similar past
borrowers and averages their outcomes. Both raw probabilities are passed
through **isotonic calibration** so a "70%" actually means 70% of similar
borrowers defaulted, then blended via **adaptive weighting** — normally 50/50,
but shifting up to 85% toward XGBoost when the applicant lands in a sparse
region of feature space (since KNN extrapolates poorly when there's nothing
similar to compare against). The 12 inputs cover loan terms, income, debt-to-
income, housing status, and credit utilization. Output is a default probability,
an approve/reject decision, a risk tier, the effective model weights used, an
outlier flag, and a per-feature **SHAP** explanation of exactly what pushed the
decision in each direction. Test set: **96.28% accuracy, 0.9567 AUC, F1 of
0.9264** on 19,256 loans never seen during training, with sub-100ms inference.

## What's Included

This is the complete SaaS app — frontend + backend + bundled model.
No training code, no notebooks, no raw data — just what you need to run it.

## Prerequisites

- **Node.js** 18+ with npm
- **Python** 3.10+ with the packages in `backend/requirements.txt`
- **System:** macOS users also need `libomp` for XGBoost (`brew install libomp`)

## Install

```bash
# 1. Python deps
cd backend
pip install -r requirements.txt
cd ..

# 2. Node deps
cd frontend
npm install
cd ..
```

## Run

```bash
./start.sh
```

Then open <http://localhost:3000>.

Or run each side manually in separate terminals:

```bash
# Terminal 1 — backend
cd backend
python3 app.py                # serves on :5001

# Terminal 2 — frontend
cd frontend
npm run dev                   # serves on :3000
```

## Stop

```bash
lsof -ti:5001,3000 | xargs kill 2>/dev/null
```

See `STOP_SERVERS.md` for more options.

## API

### `GET /health`
Returns `{ status, features, xgb_weight }`.

### `POST /predict`

**Request:**
```json
{
  "loan_amnt": 10000,
  "term": 36,
  "annual_inc": 80000,
  "dti": 10,
  "open_acc": 8,
  "pub_rec": 0,
  "revol_util": 15,
  "bc_open_to_buy": 12000,
  "bc_util": 20,
  "pub_rec_bankruptcies": 0,
  "home_ownership": "MORTGAGE"
}
```

**Response:**
```json
{
  "probability": 0.023,
  "decision": "APPROVE",
  "risk_tier": "LOW",
  "components": {
    "xgb_proba": 0.066,
    "knn_proba": 0.005,
    "xgb_weight": 0.50,
    "xgb_weight_used": 0.50
  },
  "outlier": { "is_outlier": false, "score": 0.0 },
  "shap_top": [
    { "feature": "revol_util", "value": 15.0, "impact": -0.50, "direction": "decreases_risk" },
    ...
  ]
}
```

## Layout

```
credit-risk-saas/
├── backend/
│   ├── app.py                 Flask API
│   ├── model_class.py         Ensemble class definition (needed for pickle load)
│   ├── credit_ensemble.pkl    Bundled trained model
│   ├── improve_ensemble.py    Optional — re-tune the model (needs training parquets)
│   └── requirements.txt
├── frontend/
│   ├── app/                   Next.js App Router pages
│   ├── components/            Form, ResultCard, FeatureExplanation, Sidebar, Header
│   ├── lib/api.ts             Typed fetch wrapper
│   ├── package.json
│   ├── tailwind.config.ts
│   └── tsconfig.json
├── start.sh                   Launches both servers
├── HOW_IT_WORKS.md            Plain-English explanation
├── STOP_SERVERS.md            How to stop the running servers
└── README.md                  This file
```

## Model Performance

- Test AUC: **0.9567**
- Test accuracy: **96.28%**
- F1 on default class: **0.9264**
- Trained on 57,765 historical loans, evaluated on 19,256 held-out loans

The ensemble blends a calibrated XGBoost with a calibrated KNN classifier and
uses outlier-aware adaptive weighting (more XGBoost when the borrower is
unusual). See `HOW_IT_WORKS.md` for the full pipeline.

## Notes

- The SHAP explanation comes from the XGBoost component (KNN has no native SHAP).
- Predictions are for demonstration purposes only — not a real underwriting decision.
- To point the frontend at a different backend, set `NEXT_PUBLIC_API_URL` before `npm run dev`.
