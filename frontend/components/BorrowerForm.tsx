"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { BorrowerInput, HomeOwnership } from "@/lib/api";

interface Props {
  onSubmit: (input: BorrowerInput) => void;
  loading: boolean;
}

interface NumberFieldProps {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}

function NumberField({ label, hint, value, onChange, min, max, step = 1, suffix }: NumberFieldProps) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs font-medium uppercase tracking-wider text-ink-soft/50">
        {label}
        {hint && <span className="font-normal normal-case tracking-normal text-ink-soft/30">{hint}</span>}
      </span>
      <div className="relative mt-1.5">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? NaN : parseFloat(e.target.value))}
          required
          className="block w-full rounded-2xl bg-cream-deep/60 px-4 py-3 pr-10 text-lg font-semibold text-ink outline-none transition focus:bg-cream-deep"
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-medium text-ink-soft/40">
            {suffix}
          </span>
        )}
      </div>
    </label>
  );
}

interface SectionProps {
  title: string;
  description?: string;
  children: React.ReactNode;
}

function Section({ title, description, children }: SectionProps) {
  return (
    <section className="rounded-3xl bg-cream p-6">
      <header className="mb-5">
        <h3 className="text-lg font-bold tracking-tight text-ink">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-ink-soft/50">{description}</p>}
      </header>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const DEFAULTS: BorrowerInput = {
  loan_amnt: 15000,
  term: 36,
  annual_inc: 60000,
  dti: 18,
  open_acc: 8,
  pub_rec: 0,
  revol_util: 45,
  bc_open_to_buy: 8000,
  bc_util: 55,
  pub_rec_bankruptcies: 0,
  home_ownership: "MORTGAGE",
};

export default function BorrowerForm({ onSubmit, loading }: Props) {
  const [form, setForm] = useState<BorrowerInput>(DEFAULTS);

  const set = <K extends keyof BorrowerInput>(key: K, value: BorrowerInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Section title="Loan Request" description="What are you applying for?">
        <NumberField
          label="Loan amount"
          value={form.loan_amnt}
          onChange={(v) => set("loan_amnt", v)}
          min={500}
          max={40000}
          step={500}
          suffix="$"
        />
        <label className="block">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-soft/50">Term</span>
          <div className="mt-1.5 flex gap-2">
            {[36, 60].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => set("term", t as 36 | 60)}
                className={
                  form.term === t
                    ? "flex-1 rounded-2xl bg-black px-3 py-3 text-sm font-semibold text-white"
                    : "flex-1 rounded-2xl bg-cream-deep/60 px-3 py-3 text-sm font-semibold text-ink-soft/60 transition hover:bg-cream-deep"
                }
              >
                {t} months
              </button>
            ))}
          </div>
        </label>
      </Section>

      <Section title="Income & Debt" description="Annual income and debt load">
        <NumberField
          label="Annual income"
          value={form.annual_inc}
          onChange={(v) => set("annual_inc", v)}
          min={0}
          step={1000}
          suffix="$"
        />
        <NumberField
          label="Debt-to-income"
          hint="DTI"
          value={form.dti}
          onChange={(v) => set("dti", v)}
          min={0}
          max={100}
          step={0.1}
          suffix="%"
        />
      </Section>

      <Section title="Housing">
        <label className="col-span-full block">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-soft/50">Home ownership</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {(["MORTGAGE", "OWN", "RENT"] as HomeOwnership[]).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => set("home_ownership", h)}
                className={
                  form.home_ownership === h
                    ? "rounded-2xl bg-black px-3 py-3 text-sm font-semibold text-white"
                    : "rounded-2xl bg-cream-deep/60 px-3 py-3 text-sm font-semibold text-ink-soft/60 transition hover:bg-cream-deep"
                }
              >
                {h.charAt(0) + h.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </label>
      </Section>

      <Section title="Credit History">
        <NumberField
          label="Open accounts"
          hint="open_acc"
          value={form.open_acc}
          onChange={(v) => set("open_acc", v)}
          min={0}
        />
        <NumberField
          label="Public records"
          hint="pub_rec"
          value={form.pub_rec}
          onChange={(v) => set("pub_rec", v)}
          min={0}
        />
        <NumberField
          label="Bankruptcies"
          hint="pub_rec_bankruptcies"
          value={form.pub_rec_bankruptcies}
          onChange={(v) => set("pub_rec_bankruptcies", v)}
          min={0}
        />
      </Section>

      <Section title="Credit Utilization">
        <NumberField
          label="Revolving used"
          hint="revol_util"
          value={form.revol_util}
          onChange={(v) => set("revol_util", v)}
          min={0}
          max={150}
          step={0.1}
          suffix="%"
        />
        <NumberField
          label="Card available"
          hint="bc_open_to_buy"
          value={form.bc_open_to_buy}
          onChange={(v) => set("bc_open_to_buy", v)}
          min={0}
          step={100}
          suffix="$"
        />
        <NumberField
          label="Card utilization"
          hint="bc_util"
          value={form.bc_util}
          onChange={(v) => set("bc_util", v)}
          min={0}
          max={150}
          step={0.1}
          suffix="%"
        />
      </Section>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={loading}
          className="group flex items-center gap-3 rounded-full bg-black px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:gap-4 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Scoring..." : "Get my decision"}
          <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </form>
  );
}
