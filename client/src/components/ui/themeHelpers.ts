export type WorkspaceTheme = "aurora" | "obsidian";

export const THEME_STORAGE_KEY = "school-erp-theme";

export function normalizeTheme(value: unknown): WorkspaceTheme {
  return value === "obsidian" ? "obsidian" : "aurora";
}

export function getStoredTheme(): WorkspaceTheme {
  if (typeof window === "undefined") return "aurora";
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "aurora";
  }
}

export function applyWorkspaceTheme(theme: WorkspaceTheme): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme === "obsidian" ? "dark" : "light";
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* ignore storage errors in restricted contexts */
    }
  }
}

export function getNextWorkspaceTheme(current: WorkspaceTheme): WorkspaceTheme {
  return current === "aurora" ? "obsidian" : "aurora";
}
