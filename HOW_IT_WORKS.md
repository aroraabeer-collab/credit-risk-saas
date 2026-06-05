# How the Credit Risk App Works

## In One Sentence

A borrower fills in 12 details about their loan; two machine-learning models score the risk; the app shows an approve/reject decision, the probability of default, and a plain-English explanation of why.

---

## What the User Does

1. Opens **http://localhost:3000** in a browser
2. Picks a section from the sidebar (Home, Apply, Insights, etc.)
3. Fills in the loan application form on the left (loan amount, term, income, debt-to-income, credit utilization, etc.)
4. Clicks **"Get my decision"**
5. Sees the result on the right:
   - A big card with **APPROVED / REJECTED** and a default probability percentage
   - A risk tier (LOW / MEDIUM / HIGH / VERY HIGH)
   - A confidence badge (how sure the model is)
   - Two smaller cards showing what each underlying model thought
   - A bar chart explaining **which features pushed the decision** and by how much

---

## What Happens Behind the Scenes

When the user clicks Submit:

```
Browser  ──►  Next.js frontend  ──►  Flask backend  ──►  Two ML models
                  (port 3000)              (port 5001)        + SHAP
```

### Step 1 — Frontend collects the form data

The Next.js app on **port 3000** turns the form into a JSON payload like:

```json
{
  "loan_amnt": 15000,
  "term": 36,
  "annual_inc": 60000,
  "dti": 18,
  "home_ownership": "MORTGAGE",
  ...
}
```

### Step 2 — Backend receives the request

A Python Flask server on **port 5001** receives the JSON. It:

- Converts `home_ownership: "MORTGAGE"` into the one-hot encoded numbers the models expect
- Builds a single-row table matching the exact 12 features the models were trained on

### Step 3 — Two models score the loan

The backend has a saved **ensemble model** that bundles two different machine-learning models trained on 57,765 historical loans:

**Model A — XGBoost** (gradient-boosted decision trees)
- Asks: *"do this borrower's features cross any risky thresholds I learned during training?"*
- Like a checklist of rules: `if DTI > 22 AND utilization > 60 AND term = 60 → risky`

**Model B — KNN** (k-nearest neighbors)
- Asks: *"of the 21 most-similar past borrowers, what fraction defaulted?"*
- Like asking "what happened to people like you?"

Both models output a probability between 0% and 100%.

### Step 4 — Combining the two scores

The ensemble blends the two probabilities into one final answer.

**Normal borrowers:** uses a fixed mix of `50% XGBoost + 50% KNN` (tuned for the best accuracy on a held-out validation set).

**Outlier borrowers:** if the borrower lives in a sparse region of the data (KNN can't find similar past loans), the ensemble automatically *trusts XGBoost more* — up to 85% XGBoost. Trees generalize better when there's nothing to compare against.

Both scores are also passed through a **calibration step** so that "70% default probability" really means 70% of borrowers like this actually default — not some inflated number.

### Step 5 — Explaining the decision

SHAP (a standard ML explanation tool) opens up the XGBoost tree and figures out which features contributed how much to the final score. For example:

- `dti = 32` contributed **+0.18** toward default
- `home_ownership = RENT` contributed **+0.05**
- `annual_inc = $85,000` contributed **−0.12** against default
- `revol_util = 12%` contributed **−0.09**

The backend picks the top 7 most impactful features.

### Step 6 — Response goes back

The Flask server packages everything as JSON and sends it back to the browser:

```json
{
  "probability": 0.23,
  "decision": "APPROVE",
  "risk_tier": "MEDIUM",
  "components": {
    "xgb_proba": 0.21,
    "knn_proba": 0.25,
    "xgb_weight": 0.50,
    "xgb_weight_used": 0.50
  },
  "outlier": { "is_outlier": false, "score": 0.0 },
  "shap_top": [ ... 7 features ... ]
}
```

### Step 7 — Frontend renders it

The Next.js page reads the response and renders:

- The big **decision card** in green/yellow/orange/red based on risk tier
- A **confidence badge** (high / moderate / low) based on how much the two models agreed
- An **outlier badge** when the borrower is unusual
- A **disagreement notice** (rare) when XGBoost and KNN reach opposite decisions
- A horizontal **bar chart of the top features**, color-coded by whether they pushed toward or against default

---

## Why It's Designed This Way

| Choice | Reason |
|---|---|
| Two models, not one | Each catches mistakes the other misses; ensembles are more reliable than any single model |
| Calibrated probabilities | When the app says 70%, it actually means 70% (industry-standard practice) |
| Adaptive weighting on outliers | KNN is great when there are similar past borrowers, terrible when there aren't. Detect that automatically and lean on the more robust model |
| SHAP explanations | Required by law (ECOA adverse action notices) — also makes the app trustworthy |
| Probability clipping | KNN can't say "100% definitely defaults" — it doesn't actually know that. Clip to a calibrated band |
| 50/50 blend after calibration | After calibration, XGBoost is reliable enough to pull equal weight (was 30/70 before) |

---

## The Numbers

- **Trained on:** 57,765 historical loans
- **Tested on:** 19,256 held-out loans the models never saw
- **Test accuracy:** 96.28%
- **Test AUC:** 0.9567
- **F1 score on defaults:** 0.9264
- **Inference speed:** ~100 ms per prediction

---

## File Layout

```
credit-app/
├── backend/
│   ├── app.py              Flask API — receives requests, runs the model, returns JSON
│   ├── model_class.py      The ensemble class definition (XGBoost + KNN + calibration + adaptive weighting)
│   ├── improve_ensemble.py Script that calibrates the models and tunes the weight
│   └── requirements.txt
├── frontend/
│   ├── app/page.tsx        The main page (form + result)
│   ├── components/
│   │   ├── Sidebar.tsx                 Left navigation
│   │   ├── Header.tsx                  Top bar with greeting + search
│   │   ├── BorrowerForm.tsx            12-field form
│   │   ├── ResultCard.tsx              Big decision card with confidence/outlier badges
│   │   └── FeatureExplanation.tsx      Bar chart of top SHAP features
│   └── lib/api.ts          Typed fetch wrapper for /predict
├── start.sh                Launches both servers
└── HOW_IT_WORKS.md         This file
```
