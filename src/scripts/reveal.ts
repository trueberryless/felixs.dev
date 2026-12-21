// Charts below the first screen wait with `data-waiting` until they scroll
// into view, so their entrance plays once where it can be seen. Without
// scripts they show at once.

const REVEAL_SELECTOR = "[data-reveal]:not([data-reveal-ready])";

function watch(element: HTMLElement) {
  element.dataset.revealReady = "";
  if (element.getBoundingClientRect().top < window.innerHeight * 0.9) return;

  element.dataset.waiting = "";
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      delete element.dataset.waiting;
      observer.disconnect();
    },
    { threshold: 0.3 }
  );
  observer.observe(element);
}

function watchAll() {
  for (const element of document.querySelectorAll<HTMLElement>(
    REVEAL_SELECTOR
  )) {
    watch(element);
  }
}

watchAll();
document.addEventListener("astro:page-load", watchAll);
new MutationObserver(watchAll).observe(document.documentElement, {
  childList: true,
  subtree: true,
});
