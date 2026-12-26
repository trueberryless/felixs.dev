import { drawThing } from "@/lib/scenery";
import { type Island, type World, getScenery } from "@/lib/world";

/** Draws what changed on the islands of this page, and nothing else. */
export function updateScenery(world: World) {
  for (const element of document.querySelectorAll<HTMLElement>(
    "[data-island]"
  )) {
    const things = element.querySelector("[data-things]");
    if (!things) continue;
    const scenery = getScenery(world, element.dataset.island as Island);
    const drawn = new Map(
      [...things.children].map((thing) => [
        (thing as HTMLElement).dataset.key,
        thing,
      ])
    );
    for (const thing of scenery) {
      const template = document.createElement("template");
      template.innerHTML = drawThing(thing);
      const next = template.content.firstElementChild as HTMLElement | null;
      if (!next) continue;
      if (drawn.delete(next.dataset.key)) continue;
      next.dataset.new = "";
      things.append(next);
    }
    for (const old of drawn.values()) {
      old.toggleAttribute("data-old", true);
      setTimeout(() => old.remove(), 500);
    }
  }
}
