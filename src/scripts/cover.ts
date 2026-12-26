import { adoptStyles } from "./adopt-styles";

import styles from "@/styles/cover.css?inline";

// Pages and themes change behind a circle in the page's colour that grows out
// of the click. The page stays live meanwhile, so nothing freezes.

const GROW_MS = 300;
const FADE_MS = 240;
// Half the circle's size in `styles/cover.css`.
const RADIUS = 400;

const root = document.documentElement;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const cover = document.createElement("div");
cover.className = "page-cover";
cover.setAttribute("aria-hidden", "true");
adoptStyles(styles);

let origin: { x: number; y: number } | undefined;
let growing: Promise<unknown> | undefined;
let fading: Animation | undefined;

/** Changes the page behind the cover, at once if the cover is still busy. */
export async function changeBehindCover(update: () => void, colour: string) {
  if (reducedMotion.matches || growing) {
    update();
    return;
  }
  await grow(colour);
  update();
  uncover();
}

function grow(colour = "") {
  if (growing) return growing;
  const { x, y } = origin ?? { x: innerWidth / 2, y: innerHeight / 2 };
  const reach = Math.hypot(
    Math.max(x, innerWidth - x),
    Math.max(y, innerHeight - y)
  );
  fading?.cancel();
  fading = undefined;
  cover.style.translate = `${x}px ${y}px`;
  cover.style.setProperty("--cover", colour);
  cover.toggleAttribute("data-full", colour !== "");
  if (!cover.isConnected) root.append(cover);
  cover.hidden = false;
  growing = cover
    .animate([{ scale: 0 }, { scale: (reach / RADIUS) * 1.02 }], {
      duration: GROW_MS,
      easing: "cubic-bezier(0.4, 0, 0.2, 1)",
      fill: "forwards",
    })
    .finished.catch(() => undefined);
  return growing;
}

function uncover() {
  if (!growing) return;
  growing = undefined;
  const animation = cover.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: FADE_MS,
    easing: "ease-out",
    fill: "forwards",
  });
  fading = animation;
  void animation.finished.then(clear).catch(() => undefined);
}

function clear() {
  cover.hidden = true;
  for (const animation of cover.getAnimations()) animation.cancel();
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

document.addEventListener("astro:before-preparation", (event) => {
  // Going back is instant, like people know it from their browser.
  if (reducedMotion.matches || event.navigationType === "traverse") return;
  const grown = grow();
  const load = event.loader;
  event.loader = async () => {
    await Promise.all([load(), grown]);
  };
});
document.addEventListener("astro:after-swap", uncover);
// The browser can bring back a page it left behind the cover.
addEventListener("pageshow", (event) => {
  if (event.persisted) uncover();
});
