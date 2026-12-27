const STORAGE_KEY = "cursor";
const CHANGE_EVENT = "dot:preference";

// Everyone else keeps their own cursor, which may be enlarged or recoloured.
const suitable = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (not (prefers-contrast: more)) and (not (forced-colors: active))"
);

export function isDotEnabled(): boolean {
  return suitable.matches && localStorage.getItem(STORAGE_KEY) !== "system";
}

export function setDotPreference(isWanted: boolean) {
  if (isWanted) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, "system");
  document.dispatchEvent(new Event(CHANGE_EVENT));
}

export function onDotPreferenceChange(callback: () => void) {
  document.addEventListener(CHANGE_EVENT, callback);
  suitable.addEventListener("change", callback);
}

/** Whether this device could show the dot, whatever the visitor chose. */
export function isDotSuitable(): boolean {
  return suitable.matches;
}
