/**
 * Typed wrapper around the Flask backend's /predict endpoint.
 */

export type HomeOwnership = "MORTGAGE" | "OWN" | "RENT";

export interface BorrowerInput {
  loan_amnt: number;
  term: 36 | 60;
  annual_inc: number;
  dti: number;
  open_acc: number;
  pub_rec: number;
  revol_util: number;
  bc_open_to_buy: number;
  bc_util: number;
  pub_rec_bankruptcies: number;
  home_ownership: HomeOwnership;
}

export interface ShapDriver {
  feature: string;
  value: number;
  impact: number;
  direction: "increases_risk" | "decreases_risk";
}

export interface PredictionResult {
  probability: number;
  decision: "APPROVE" | "REJECT";
  risk_tier: "LOW" | "MEDIUM" | "HIGH" | "VERY HIGH";
  components: {
    xgb_proba: number;
    knn_proba: number;
    xgb_weight: number;       // base trained weight
    xgb_weight_used: number;  // effective weight after adaptive adjustment
  };
  outlier: {
    is_outlier: boolean;
    score: number; // 0 = in-distribution, 1 = severe outlier
  };
  shap_top: ShapDriver[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001";

export async function predictBorrower(input: BorrowerInput): Promise<PredictionResult> {
  const res = await fetch(`${API_URL}/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? `Request failed (${res.status})`);
  }

  return res.json();
}
