"use client";

import { Search, Bell } from "lucide-react";

interface Props {
  title: string;
  subtitle: string;
}

export default function Header({ title, subtitle }: Props) {
  return (
    <header className="flex items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-ink-soft/60">{subtitle}</p>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <label className="hidden items-center gap-2 rounded-full bg-cream px-4 py-2.5 text-sm text-ink-soft/60 transition focus-within:bg-cream-deep sm:flex">
          <Search size={16} strokeWidth={2} />
          <input
            type="text"
            placeholder="Search something"
            className="w-48 bg-transparent outline-none placeholder:text-ink-soft/40"
          />
        </label>

        <button
          type="button"
          className="relative flex h-10 w-10 items-center justify-center rounded-full bg-cream transition hover:bg-cream-deep"
          aria-label="Notifications"
        >
          <Bell size={16} strokeWidth={2} />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-rose-500" />
        </button>

        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 to-rose-300 text-sm font-semibold text-ink">
          A
        </div>
      </div>
    </header>
  );
}
