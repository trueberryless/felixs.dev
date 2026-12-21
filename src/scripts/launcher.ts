const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/**
 * Applies a change to the result rows and glides them from where they were.
 * Rows that come into view rise in, rows that stay slide to their new place.
 */
export function animateResults(rows: HTMLElement[], change: () => void) {
  const isReduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const before = new Map<HTMLElement, number>();
  if (!isReduced) {
    for (const row of rows) {
      if (!row.hidden) before.set(row, row.getBoundingClientRect().top);
    }
  }

  change();
  if (isReduced) return;

  let entering = 0;
  for (const row of rows) {
    if (row.hidden) continue;
    const top = row.getBoundingClientRect().top;
    const previous = before.get(row);
    if (previous === undefined) {
      row.animate(
        [
          { opacity: 0, transform: "translateY(10px) scale(0.98)" },
          { opacity: 1, transform: "none" },
        ],
        {
          delay: entering++ * 30,
          duration: 320,
          easing: EASE,
          fill: "backwards",
        }
      );
    } else if (previous !== top) {
      row.animate(
        [
          { transform: `translateY(${previous - top}px)` },
          { transform: "none" },
        ],
        { duration: 380, easing: EASE }
      );
    }
  }
}
