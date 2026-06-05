"use client";

import { useState } from "react";
import { Sparkles, Clock, BarChart3, Settings as SettingsIcon } from "lucide-react";
import Sidebar, { type NavKey } from "@/components/Sidebar";
import Header from "@/components/Header";
import BorrowerForm from "@/components/BorrowerForm";
import ResultCard from "@/components/ResultCard";
import FeatureExplanation from "@/components/FeatureExplanation";
import { predictBorrower, type BorrowerInput, type PredictionResult } from "@/lib/api";

const SECTION_TITLES: Record<NavKey, { title: string; subtitle: string }> = {
  home: {
    title: "Hello, Applicant!",
    subtitle: "Tell us about your loan and we'll assess your credit risk in seconds.",
  },
  apply: {
    title: "New Application",
    subtitle: "Fill in your details to get an instant credit decision.",
  },
  history: {
    title: "Your History",
    subtitle: "Previous applications and their outcomes.",
  },
  insights: {
    title: "Model Insights",
    subtitle: "How our ensemble model performs and what drives its decisions.",
  },
  settings: {
    title: "Settings",
    subtitle: "Manage your account preferences.",
  },
};

export default function Home() {
  const [section, setSection] = useState<NavKey>("home");
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (input: BorrowerInput) => {
    setLoading(true);
    setError(null);
    try {
      const r = await predictBorrower(input);
      setResult(r);
      requestAnimationFrame(() => {
        document.getElementById("result")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const headerInfo = SECTION_TITLES[section];

  return (
    <main className="min-h-screen bg-lavender p-3 sm:p-6">
      <div className="mx-auto flex max-w-7xl gap-6">
        <Sidebar active={section} onSelect={setSection} />

        <div className="min-w-0 flex-1 space-y-6">
          <Header title={headerInfo.title} subtitle={headerInfo.subtitle} />

          {(section === "home" || section === "apply") && (
            <div className="grid gap-6 xl:grid-cols-5">
              <div className="xl:col-span-3">
                <BorrowerForm onSubmit={handleSubmit} loading={loading} />
              </div>

              <div id="result" className="space-y-6 xl:col-span-2">
                {error && (
                  <div className="rounded-3xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
                    <strong className="block font-bold">Couldn&apos;t reach the model.</strong>
                    <span className="text-xs">{error}</span>
                    <p className="mt-2 text-xs">
                      Is the backend running on{" "}
                      <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">
                        localhost:5001
                      </code>
                      ?
                    </p>
                  </div>
                )}

                {!result && !error && <Placeholder />}

                {result && (
                  <>
                    <ResultCard result={result} />
                    <FeatureExplanation drivers={result.shap_top} />
                  </>
                )}
              </div>
            </div>
          )}

          {section === "history" && <ComingSoon icon={Clock} label="History" />}
          {section === "insights" && <Insights />}
          {section === "settings" && <ComingSoon icon={SettingsIcon} label="Settings" />}

          <footer className="pt-6 text-xs text-ink-soft/40">
            Ensemble of XGBoost + KNN trained on 96k credit applications. Demo purposes only.
          </footer>
        </div>
      </div>
    </main>
  );
}

function Placeholder() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-lavender-card p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-black">
          <Sparkles size={20} className="text-white" />
        </div>
        <h3 className="mt-5 text-2xl font-bold tracking-tight text-ink">
          Get your credit decision
        </h3>
        <p className="mt-2 text-sm text-ink-soft/60">
          Fill in your application on the left. We&apos;ll show your probability of default and the
          top factors driving the decision.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Stat label="Accuracy" value="95.85%" />
        <Stat label="Model AUC" value="0.96" />
        <Stat label="Features" value="12" />
        <Stat label="Training rows" value="96k" />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-cream p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft/50">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-ink">{value}</p>
    </div>
  );
}

function ComingSoon({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
}) {
  return (
    <div className="rounded-3xl bg-cream p-12 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-card">
        <Icon size={24} className="text-ink" />
      </div>
      <h3 className="mt-5 text-xl font-bold tracking-tight text-ink">{label} coming soon</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ink-soft/60">
        This section is under construction. For now, head over to{" "}
        <strong className="text-ink">Home</strong> to score a new application.
      </p>
    </div>
  );
}

function Insights() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-lavender-card p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-black">
          <BarChart3 size={20} className="text-white" />
        </div>
        <h3 className="mt-5 text-2xl font-bold tracking-tight text-ink">Model performance</h3>
        <p className="mt-2 text-sm text-ink-soft/60">
          The ensemble combines XGBoost (35% weight) with KNN (65% weight) for better accuracy on
          unseen applicants.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Test accuracy" value="95.85%" />
        <Stat label="Test AUC" value="0.9558" />
        <Stat label="Default precision" value="0.943" />
        <Stat label="Default recall" value="0.894" />
      </div>

      <div className="rounded-3xl bg-cream p-6">
        <h4 className="text-base font-bold text-ink">How the ensemble works</h4>
        <ol className="mt-3 space-y-2 text-sm text-ink-soft/80">
          <li>
            <strong className="text-ink">1.</strong> XGBoost looks at feature splits (e.g., DTI &gt;
            22 AND utilization &gt; 60 = risky).
          </li>
          <li>
            <strong className="text-ink">2.</strong> KNN finds the 7 most similar past borrowers and
            checks their outcomes.
          </li>
          <li>
            <strong className="text-ink">3.</strong> Both probabilities are blended with the trained
            weights to produce the final decision.
          </li>
        </ol>
      </div>
    </div>
  );
}
