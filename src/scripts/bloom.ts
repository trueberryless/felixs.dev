// Pages and themes grow from the last click, and shrink back into it on back.

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
// Half the ring's size in `styles/bloom.css`.
const RING_RADIUS = 200;
const root = document.documentElement;
const ring = document.createElement("div");
ring.className = "bloom-ring";
ring.setAttribute("aria-hidden", "true");

let current: ViewTransition | undefined;
let origin: { x: number; y: number } | undefined;

/** Applies a change to the page as a drop growing from the last click. */
export function bloom(update: () => void) {
  if (!document.startViewTransition || reducedMotion.matches) {
    update();
    return;
  }
  setBloom(root, "in");
  clearAfter(document.startViewTransition(update));
}

// The ring rides the drop's edge and only exists while a page opens.
function clearAfter(transition: ViewTransition) {
  current = transition;
  void transition.finished.finally(() => {
    if (current === transition) delete root.dataset.bloom;
  });
}

function setBloom(element: HTMLElement, direction: "in" | "out") {
  const { x, y } = origin ?? { x: innerWidth / 2, y: innerHeight / 2 };
  const reach = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y)
  );
  if (!ring.isConnected) root.append(ring);
  element.dataset.bloom = direction;
  element.style.setProperty("--bloom-x", `${Math.round(x)}px`);
  element.style.setProperty("--bloom-y", `${Math.round(y)}px`);
  element.style.setProperty("--bloom-reach", `${Math.ceil(reach)}px`);
  element.style.setProperty("--bloom-scale", String(reach / RING_RADIUS));
}

addEventListener(
  "click",
  (event) => {
    if (event.detail > 0) {
      origin = { x: event.clientX, y: event.clientY };
      return;
    }
    const box = (event.target as Element).getBoundingClientRect();
    origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  },
  { capture: true }
);

document.addEventListener("astro:before-swap", (event) => {
  setBloom(
    event.newDocument.documentElement,
    event.direction === "back" ? "out" : "in"
  );
  clearAfter(event.viewTransition);
});
