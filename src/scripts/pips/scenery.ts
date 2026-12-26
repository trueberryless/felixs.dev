import type { Point } from "@/lib/dot-outline";
import { drawRow } from "@/lib/scenery";
import { type Island, type World, getScenery } from "@/lib/world";

/** The Pips that play a part in a scene hop when someone pokes them. */
export function watchScene(celebrate: (at: Point) => void) {
  addEventListener("pointerdown", (event) => {
    const actor = (event.target as Element).closest("[data-poke]");
    if (!actor) return;
    celebrate({ x: event.clientX, y: event.clientY });
    actor.animate(
      [
        { translate: "0 0" },
        { offset: 0.35, translate: "0 -18px" },
        { offset: 0.7, translate: "0 0" },
        { offset: 0.84, translate: "0 -5px" },
        { translate: "0 0" },
      ],
      { duration: 620, easing: "ease-in-out" }
    );
  });
}

/** Draws what changed on the land of this page, and nothing else. */
export function updateScenery(world: World) {
  for (const layer of document.querySelectorAll<HTMLElement>("[data-things]")) {
    const { island } =
      layer.closest<HTMLElement>("[data-island]")?.dataset ?? {};
    const template = document.createElement("template");
    template.innerHTML = drawRow(
      getScenery(world, island as Island),
      layer.dataset.things === "back" ? "back" : "front"
    );
    const drawn = new Map(
      [...layer.children].map((thing) => [
        (thing as HTMLElement).dataset.key,
        thing,
      ])
    );
    for (const next of [...template.content.children] as HTMLElement[]) {
      if (drawn.delete(next.dataset.key)) continue;
      next.dataset.new = "";
      layer.append(next);
    }
    for (const old of drawn.values()) {
      old.toggleAttribute("data-old", true);
      setTimeout(() => old.remove(), 500);
    }
  }
}
