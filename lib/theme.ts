"use client";

import { useSyncExternalStore } from "react";

export const THEME_EVENT = "gold-tracker-theme-change";

const emptySubscribe = () => () => {};

function subscribeTheme(callback: () => void): () => void {
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

function getServerSnapshot(): boolean {
  return false;
}

export function toggleDocumentTheme(): void {
  const nextDark = !document.documentElement.classList.contains("dark");
  document.documentElement.classList.toggle("dark", nextDark);
  try {
    localStorage.setItem("theme", nextDark ? "dark" : "light");
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function useThemeState(): {
  isClient: boolean;
  isDark: boolean;
  toggleTheme: () => void;
} {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerSnapshot
  );

  return {
    isClient,
    isDark,
    toggleTheme: toggleDocumentTheme,
  };
}
