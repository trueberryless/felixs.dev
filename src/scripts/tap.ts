import "@/styles/tap.css";

// Touch screens have no cursor to change, so taps answer with a drop of ink.

const CONTROL =
  "a[href], button:not(:disabled), label, summary, [role='button']";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// `click` instead of `pointerdown`, so scrolling never leaves drops behind.
document.addEventListener("click", dripInk, { capture: true });

function dripInk(event: MouseEvent) {
  const { clientX, clientY, pointerType } = event as PointerEvent;
  if (pointerType !== "touch" || reducedMotion.matches) return;
  if (!(event.target as Element).closest(CONTROL)) return;

  const drop = document.createElement("span");
  drop.className = "tap-drop";
  drop.setAttribute("aria-hidden", "true");
  drop.style.left = `${clientX}px`;
  drop.style.top = `${clientY}px`;
  document.documentElement.append(drop);
  void drop
    .animate(
      [
        { opacity: 0.4, scale: 0.2 },
        { offset: 0.5, opacity: 0.2, scale: 1.1 },
        { opacity: 0, scale: 1.25 },
      ],
      { duration: 460, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" }
    )
    .finished.finally(() => drop.remove());
}
