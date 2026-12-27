type Pips = typeof import(".");

declare global {
  interface Window {
    pips?: Promise<Pips>;
  }
}

/**
 * The one and only world of this page. The dev server can hand out a module
 * twice after a change, which would bring everybody twice.
 */
export function loadPips(): Promise<Pips> {
  window.pips ??= import(".");
  return window.pips;
}
