/** Appearance setting. Light is the default; "system" follows the phone. */
export type ThemePref = "light" | "dark" | "system";

export const THEME_KEY = "split.theme";

/** Runs in <head> before the first paint, so the page never flashes the wrong theme. Keep in sync with applyTheme. */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_KEY}")||"light";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")}catch(e){}})()`;

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "dark" || v === "system" ? v : "light";
  } catch {
    return "light";
  }
}

export function isDark(pref: ThemePref) {
  return pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

export function applyTheme(pref: ThemePref) {
  document.documentElement.setAttribute("data-theme", isDark(pref) ? "dark" : "light");
  window.dispatchEvent(new Event("split-theme"));
}

export function saveThemePref(pref: ThemePref) {
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* private mode: still apply for this visit */
  }
  applyTheme(pref);
}
