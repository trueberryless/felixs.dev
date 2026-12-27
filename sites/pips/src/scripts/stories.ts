// Charts draw themselves once their section comes into view. Sections come from
// the server a little later, so the list is watched.

const observer = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      (target as HTMLElement).dataset.active = "true";
      observer.unobserve(target);
    }
  },
  { rootMargin: "0px 0px -18% 0px" }
);

function watchStories() {
  for (const story of document.querySelectorAll(
    ".story-frame:not([data-active])"
  ))
    observer.observe(story);
}

document.addEventListener("astro:page-load", () => {
  watchStories();
  const journey = document.querySelector("[data-journey]");
  if (!journey) return;
  new MutationObserver(watchStories).observe(journey, {
    childList: true,
    subtree: true,
  });
});
