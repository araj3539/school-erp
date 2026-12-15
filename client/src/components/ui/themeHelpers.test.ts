import { describe, expect, it, beforeEach } from "vitest";
import {
  THEME_STORAGE_KEY,
  applyWorkspaceTheme,
  getNextWorkspaceTheme,
  getStoredTheme,
  normalizeTheme,
} from "./themeHelpers";

describe("futuristic workspace theme helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("normalizes unknown values to aurora and toggles cleanly", () => {
    expect(normalizeTheme("obsidian")).toBe("obsidian");
    expect(normalizeTheme("aurora")).toBe("aurora");
    expect(normalizeTheme("invalid")).toBe("aurora");
    expect(getNextWorkspaceTheme("aurora")).toBe("obsidian");
    expect(getNextWorkspaceTheme("obsidian")).toBe("aurora");
  });

  it("persists and applies data-theme attribute to document root", () => {
    applyWorkspaceTheme("obsidian");
    expect(document.documentElement.getAttribute("data-theme")).toBe("obsidian");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("obsidian");
    expect(getStoredTheme()).toBe("obsidian");

    applyWorkspaceTheme("aurora");
    expect(document.documentElement.getAttribute("data-theme")).toBe("aurora");
    expect(getStoredTheme()).toBe("aurora");
  });
});
