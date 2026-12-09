"use client";

import { Moon, Sun } from "lucide-react";
import { useThemeState } from "@/lib/theme";

export function ThemeToggle() {
  const { isClient, isDark, toggleTheme } = useThemeState();

  if (!isClient) {
    return (
      <div
        aria-hidden="true"
        className="h-9 w-9 rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
      title={isDark ? "Ganti ke Light Mode" : "Ganti ke Dark Mode"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:border-amber-400 hover:text-amber-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-amber-500/60 dark:hover:text-amber-400"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
