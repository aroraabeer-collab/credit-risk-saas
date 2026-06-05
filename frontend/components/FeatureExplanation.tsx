"use client";

import { useState } from "react";
import { Activity } from "lucide-react";
import type { ShapDriver } from "@/lib/api";

const PRETTY_NAMES: Record<string, string> = {
  loan_amnt:            "Loan amount",
  term:                 "Loan term",
  annual_inc:           "Annual income",
  dti:                  "Debt-to-income",
  open_acc:             "Open accounts",
  pub_rec:              "Public records",
  revol_util:           "Revolving util.",
  bc_open_to_buy:       "Card available",
  bc_util:              "Card utilization",
  pub_rec_bankruptcies: "Bankruptcies",
  home_ownership_OWN:   "Owns home",
  home_ownership_RENT:  "Rents home",
};

function formatValue(feature: string, value: number): string {
  if (feature === "loan_amnt" || feature === "annual_inc" || feature === "bc_open_to_buy")
    return `$${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (feature === "dti" || feature === "revol_util" || feature === "bc_util")
    return `${value.toFixed(1)}%`;
  if (feature === "term") return `${value.toFixed(0)} mo`;
  if (feature.startsWith("home_ownership_")) return value === 1 ? "Yes" : "No";
  return value.toString();
}

interface Props {
  drivers: ShapDriver[];
}

type View = "all" | "risk" | "safety";

export default function FeatureExplanation({ drivers }: Props) {
  const [view, setView] = useState<View>("all");

  // Pick top 7 by absolute impact for the chart
  const top = [...drivers]
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
    .slice(0, 7);

  const filtered =
    view === "risk"   ? top.filter((d) => d.impact > 0) :
    view === "safety" ? top.filter((d) => d.impact < 0) :
    top;

  const maxAbs = Math.max(...top.map((d) => Math.abs(d.impact)), 0.001);

  // Vertical-bar chart heights normalised to 0-100 of chart area
  return (
    <div className="rounded-3xl bg-cream p-6">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink">
            <Activity size={18} strokeWidth={2.4} />
            Why the model decided
          </div>
          <p className="mt-0.5 text-xs text-ink-soft/50">
            SHAP attribution from the XGBoost component
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-full bg-cream-deep p-1 text-xs">
          {(["all", "risk", "safety"] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={
                view === v
                  ? "rounded-full bg-black px-3 py-1.5 font-semibold text-white"
                  : "rounded-full px-3 py-1.5 font-medium text-ink-soft/60 transition hover:text-ink"
              }
            >
              {v === "all" ? "All" : v === "risk" ? "Risk" : "Safety"}
            </button>
          ))}
        </div>
      </header>

      {/* Vertical bar chart */}
      <div className="flex h-44 items-end justify-between gap-2 sm:gap-3">
        {filtered.map((d) => {
          const heightPct = (Math.abs(d.impact) / maxAbs) * 100;
          const isRisk = d.impact > 0;
          return (
            <div key={d.feature} className="flex flex-1 flex-col items-center gap-2">
              <div className="relative flex h-full w-full items-end">
                <div
                  className={`w-full rounded-t-xl transition-all ${
                    isRisk ? "bg-black" : "bg-lavender-deep"
                  }`}
                  style={{ height: `${Math.max(heightPct, 6)}%` }}
                  title={`${d.impact > 0 ? "+" : ""}${d.impact.toFixed(2)}`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Labels under bars */}
      <div className="mt-3 flex justify-between gap-2 sm:gap-3">
        {filtered.map((d) => (
          <div key={d.feature} className="flex flex-1 flex-col items-center text-center">
            <span className="text-[10px] font-medium uppercase tracking-wider text-ink-soft/50">
              {(PRETTY_NAMES[d.feature] ?? d.feature).split(" ")[0]}
            </span>
          </div>
        ))}
      </div>

      {/* Detail list below chart */}
      <ul className="mt-5 grid gap-2 sm:grid-cols-2">
        {filtered.map((d) => {
          const isRisk = d.impact > 0;
          return (
            <li
              key={d.feature}
              className="flex items-center justify-between rounded-2xl bg-cream-deep px-4 py-3"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ink">
                  {PRETTY_NAMES[d.feature] ?? d.feature}
                </div>
                <div className="mt-0.5 text-xs text-ink-soft/50">
                  {formatValue(d.feature, d.value)}
                </div>
              </div>
              <div className="ml-3 text-right">
                <span
                  className={`text-sm font-bold tabular-nums ${
                    isRisk ? "text-rose-600" : "text-emerald-600"
                  }`}
                >
                  {d.impact > 0 ? "+" : ""}
                  {d.impact.toFixed(2)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Legend */}
      <div className="mt-4 flex justify-end gap-4 text-[11px] text-ink-soft/50">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-black" /> increases risk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-lavender-deep" /> reduces risk
        </span>
      </div>
    </div>
  );
}
