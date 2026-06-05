"use client";

import { Home, FileText, History, BarChart3, Settings } from "lucide-react";

export type NavKey = "home" | "apply" | "history" | "insights" | "settings";

interface NavItem {
  key: NavKey;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  label: string;
}

const NAV: NavItem[] = [
  { key: "home",     icon: Home,      label: "Home" },
  { key: "apply",    icon: FileText,  label: "Apply" },
  { key: "history",  icon: History,   label: "History" },
  { key: "insights", icon: BarChart3, label: "Insights" },
  { key: "settings", icon: Settings,  label: "Settings" },
];

interface Props {
  active: NavKey;
  onSelect: (key: NavKey) => void;
}

export default function Sidebar({ active, onSelect }: Props) {
  return (
    <aside className="hidden w-44 shrink-0 flex-col gap-8 rounded-3xl bg-lavender-card p-5 lg:flex">
      {/* Logo */}
      <button
        type="button"
        onClick={() => onSelect("home")}
        className="flex items-center gap-2 px-2"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-black">
          <span className="text-base font-bold text-white">C</span>
        </div>
        <span className="text-sm font-semibold tracking-tight text-ink">Credo</span>
      </button>

      {/* Nav */}
      <nav className="flex flex-col gap-2">
        {NAV.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect(item.key)}
              className={
                isActive
                  ? "flex items-center gap-3 rounded-full bg-black px-4 py-2.5 text-sm font-medium text-white shadow-sm"
                  : "flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-ink-soft/70 transition hover:bg-white/40 hover:text-ink"
              }
            >
              <Icon size={18} strokeWidth={2} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-2xl bg-cream p-4 text-xs">
        <div className="font-semibold text-ink">Need help?</div>
        <p className="mt-1 text-ink-soft/60">Our team can walk you through your credit score.</p>
      </div>
    </aside>
  );
}
