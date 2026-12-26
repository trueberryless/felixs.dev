import type { Point } from "@/lib/dot-outline";

const RAIN_MS = 4200;
const DROPS = 14;

/** A cloud that puffs up where a circle was drawn and rains on an island. */
export function rain(
  layer: HTMLElement,
  from: Point & { size: number },
  over: Point
) {
  const cloud = document.createElement("div");
  cloud.className = "rain";
  const width = Math.max(110, Math.min(210, from.size));
  cloud.style.width = `${width}px`;
  cloud.innerHTML = `
    <svg viewBox="0 0 230 104"><g fill="oklch(0.84 0.07 240)">${getPuffs(8)}</g><g fill="white">${getPuffs(0)}</g></svg>
    <div class="rain-drops">${Array.from(
      { length: DROPS },
      (_, index) =>
        `<i style="left:${14 + (index / DROPS) * 74}%;animation-delay:${-(index * 0.37) % 0.9}s"></i>`
    ).join("")}</div>`;
  layer.append(cloud);
  const at = ({ x, y }: Point) => `translate(${x - width / 2}px, ${y - 50}px)`;
  void cloud
    .animate(
      [
        { opacity: 0, transform: `${at(from)} scale(0.2)` },
        { offset: 0.1, opacity: 1, transform: `${at(from)} scale(1.08)` },
        { offset: 0.16, transform: at(from) },
        { offset: 0.38, transform: at(over) },
        { offset: 0.9, opacity: 1, transform: at(over) },
        { opacity: 0, transform: `${at(over)} scale(0.6)` },
      ],
      { duration: RAIN_MS, easing: "ease-in-out", fill: "both" }
    )
    .finished.finally(() => cloud.remove());
  setTimeout(() => cloud.toggleAttribute("data-raining", true), RAIN_MS * 0.38);
}

function getPuffs(sink: number) {
  return [
    [46, 62, 30],
    [84, 44, 38],
    [128, 40, 34],
    [164, 60, 30],
    [105, 66, 34],
  ]
    .map(([x, y = 0, r]) => `<circle cx="${x}" cy="${y + sink}" r="${r}"/>`)
    .join("");
}
