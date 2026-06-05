"use client";

import {
  TrendingDown,
  TrendingUp,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Compass,
} from "lucide-react";
import type { PredictionResult } from "@/lib/api";

const TIER_RING: Record<PredictionResult["risk_tier"], string> = {
  LOW:         "bg-emerald-500",
  MEDIUM:      "bg-amber-400",
  HIGH:        "bg-orange-500",
  "VERY HIGH": "bg-rose-600",
};

interface Props {
  result: PredictionResult;
}

function singleModelDecision(p: number): "APPROVE" | "REJECT" {
  return p >= 0.5 ? "REJECT" : "APPROVE";
}

function confidenceLevel(gap: number): {
  label: string;
  color: string;
  bg: string;
  description: string;
} {
  // KNN and XGBoost see the world very differently, so some gap is normal.
  // We only call it "low confidence" when the gap is genuinely large.
  if (gap < 0.2)
    return {
      label: "High confidence",
      color: "text-emerald-700",
      bg: "bg-emerald-100",
      description: "Both models agree closely on the risk.",
    };
  if (gap < 0.4)
    return {
      label: "Moderate confidence",
      color: "text-amber-700",
      bg: "bg-amber-100",
      description: "Models differ in degree but agree on direction.",
    };
  return {
    label: "Low confidence",
    color: "text-rose-700",
    bg: "bg-rose-100",
    description: "Models disagree substantially — this profile may be unusual.",
  };
}

export default function ResultCard({ result }: Props) {
  const pct = (result.probability * 100).toFixed(1);
  const approved = result.decision === "APPROVE";
  const Icon = approved ? ShieldCheck : ShieldAlert;

  const xgbDec = singleModelDecision(result.components.xgb_proba);
  const knnDec = singleModelDecision(result.components.knn_proba);
  const gap = Math.abs(result.components.xgb_proba - result.components.knn_proba);
  const confidence = confidenceLevel(gap);
  // Only flag a "real" disagreement when the decisions differ AND the gap is large
  const modelsDisagree = xgbDec !== knnDec && gap >= 0.3;

  const isOutlier = result.outlier?.is_outlier ?? false;
  const xgbWeightUsed = result.components.xgb_weight_used ?? result.components.xgb_weight;
  const knnWeightUsed = 1 - xgbWeightUsed;

  return (
    <div className="space-y-4">
      {/* Hero */}
      <div className="rounded-3xl bg-lavender-card p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-ink-soft/50">
              Default probability
            </p>
            <p className="mt-2 text-5xl font-bold tracking-tight tabular-nums text-ink">
              {pct}
              <span className="text-2xl text-ink-soft/40">%</span>
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-black">
            <Icon size={20} strokeWidth={2.2} className="text-white" />
          </div>
        </div>

        {/* Decision + tier + confidence */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-black px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white">
            {approved ? "Approved" : "Rejected"}
          </span>
          <span className="flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-xs font-semibold text-ink">
            <span className={`h-2 w-2 rounded-full ${TIER_RING[result.risk_tier]}`} />
            {result.risk_tier} risk
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${confidence.bg} ${confidence.color}`}
          >
            {gap < 0.1 ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
            {confidence.label}
          </span>
          {isOutlier && (
            <span
              className="flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-700"
              title={`Outlier score: ${(result.outlier.score * 100).toFixed(0)}%`}
            >
              <Compass size={12} />
              Outlier profile
            </span>
          )}
        </div>

        {/* Probability bar */}
        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-white/40">
          <div
            className={`h-full rounded-full ${TIER_RING[result.risk_tier]}`}
            style={{ width: `${Math.min(100, result.probability * 100)}%` }}
          />
        </div>

        <p className="mt-3 text-xs text-ink-soft/50">{confidence.description}</p>
      </div>

      {/* Component cards — show decision each model would give alone */}
      <div className="grid grid-cols-2 gap-4">
        <ComponentCard
          name="XGBoost"
          subtitle={`weight ${xgbWeightUsed.toFixed(2)}${
            isOutlier ? ` (boosted from ${result.components.xgb_weight.toFixed(2)})` : ""
          }`}
          value={result.components.xgb_proba}
          decision={xgbDec}
          isLeading={result.components.xgb_proba > result.components.knn_proba}
          variant="cream"
        />
        <ComponentCard
          name="KNN"
          subtitle={`weight ${knnWeightUsed.toFixed(2)}${isOutlier ? " (reduced)" : ""}`}
          value={result.components.knn_proba}
          decision={knnDec}
          isLeading={result.components.knn_proba > result.components.xgb_proba}
          variant="cream-deep"
        />
      </div>

      {/* Outlier explanation */}
      {isOutlier && (
        <div className="rounded-3xl bg-indigo-50 p-4">
          <div className="flex items-start gap-2 text-xs">
            <Compass size={14} className="mt-0.5 shrink-0 text-indigo-700" />
            <p className="text-indigo-900/90">
              <strong className="font-semibold">Outlier profile detected.</strong> Your borrower
              lives in a sparse region of the training data — KNN can&apos;t find similar past
              applicants. The model automatically gave XGBoost more weight (
              {(xgbWeightUsed * 100).toFixed(0)}% vs base{" "}
              {(result.components.xgb_weight * 100).toFixed(0)}%) since trees generalize more
              reliably to unfamiliar inputs.
            </p>
          </div>
        </div>
      )}

      {/* Disagreement notice */}
      {modelsDisagree && (
        <div className="rounded-3xl border-2 border-amber-300 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-200">
              <AlertTriangle size={16} className="text-amber-800" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-bold text-amber-900">
                Models disagree on the decision
              </h4>
              <p className="mt-1 text-xs text-amber-800/80">
                This profile may be outside typical training data. XGBoost handles outliers more
                reliably than KNN — consider weighting its verdict more heavily.
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <SoloDecision
                  name="XGBoost alone"
                  decision={xgbDec}
                  probability={result.components.xgb_proba}
                  recommended
                />
                <SoloDecision
                  name="KNN alone"
                  decision={knnDec}
                  probability={result.components.knn_proba}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* High-confidence agreement notice */}
      {!modelsDisagree && gap < 0.1 && (
        <div className="rounded-3xl bg-emerald-50 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 size={14} />
            Both models agree — decision is well-supported (gap {(gap * 100).toFixed(1)} pts)
          </div>
        </div>
      )}
    </div>
  );
}

function ComponentCard({
  name,
  subtitle,
  value,
  decision,
  isLeading,
  variant,
}: {
  name: string;
  subtitle: string;
  value: number;
  decision: "APPROVE" | "REJECT";
  isLeading: boolean;
  variant: "cream" | "cream-deep";
}) {
  const Trend = isLeading ? TrendingUp : TrendingDown;
  const isReject = decision === "REJECT";
  return (
    <div
      className={`relative overflow-hidden rounded-3xl p-5 ${
        variant === "cream" ? "bg-cream" : "bg-cream-deep"
      }`}
    >
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft/60">{name}</p>
        <Trend size={16} className={isLeading ? "text-rose-500" : "text-emerald-600"} />
      </div>
      <p className="mt-4 text-2xl font-bold tabular-nums text-ink">{(value * 100).toFixed(1)}%</p>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[11px] text-ink-soft/40">{subtitle}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            isReject ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
          }`}
        >
          {decision}
        </span>
      </div>
    </div>
  );
}

function SoloDecision({
  name,
  decision,
  probability,
  recommended,
}: {
  name: string;
  decision: "APPROVE" | "REJECT";
  probability: number;
  recommended?: boolean;
}) {
  const isReject = decision === "REJECT";
  return (
    <div
      className={`rounded-2xl p-3 ${
        recommended ? "border-2 border-amber-400 bg-white" : "border border-amber-200 bg-amber-100/50"
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900/70">
          {name}
        </p>
        {recommended && (
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-950">
            Trust
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span
          className={`text-sm font-bold uppercase tracking-wider ${
            isReject ? "text-rose-700" : "text-emerald-700"
          }`}
        >
          {decision}
        </span>
        <span className="text-base font-bold tabular-nums text-ink">
          {(probability * 100).toFixed(1)}%
        </span>
      </div>
    </div>
  );
}
