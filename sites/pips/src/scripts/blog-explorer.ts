import { floatCovers } from "./blog-cover";

// Search and topic filters for the blog list.

class BlogExplorer extends HTMLElement {
  #topics = new Set<string>();
  #query = "";
  #cleanup = new AbortController();

  connectedCallback() {
    if (this.dataset.ready !== undefined) return;
    this.dataset.ready = "";

    this.querySelector<HTMLInputElement>("[data-search]")?.addEventListener(
      "input",
      (event) => {
        this.#query = (event.target as HTMLInputElement).value
          .trim()
          .toLowerCase();
        this.#apply();
      }
    );
    this.querySelector<HTMLButtonElement>("[data-more]")?.addEventListener(
      "click",
      (event) => {
        const more = event.currentTarget as HTMLButtonElement;
        const isOpen = more.getAttribute("aria-expanded") !== "true";
        more.setAttribute("aria-expanded", String(isOpen));
        for (const topic of this.querySelectorAll<HTMLElement>(
          "[data-extra]"
        )) {
          topic.hidden =
            !isOpen && !this.#topics.has(topic.dataset.topic ?? "");
        }
        more.textContent = isOpen
          ? "Fewer topics"
          : `${this.querySelectorAll("[data-extra]").length} more topics`;
      }
    );
    this.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>(
        "[data-topic]"
      );
      const topic = button?.dataset.topic;
      if (!button || !topic) return;
      if (this.#topics.has(topic)) this.#topics.delete(topic);
      else this.#topics.add(topic);
      button.setAttribute("aria-pressed", String(this.#topics.has(topic)));
      this.#apply();
    });
    floatCovers(this, this.#cleanup.signal);
  }

  disconnectedCallback() {
    this.#cleanup.abort();
  }

  #apply() {
    const change = () => {
      let shown = 0;
      for (const post of this.querySelectorAll<HTMLElement>(".post")) {
        const topics = (post.dataset.topics ?? "").split("\u001f");
        const matches =
          (this.#topics.size === 0 ||
            topics.some((topic) => this.#topics.has(topic))) &&
          (!this.#query || (post.dataset.search ?? "").includes(this.#query));
        post.hidden = !matches;
        if (matches) shown++;
      }
      for (const year of this.querySelectorAll<HTMLElement>("[data-year]")) {
        year.hidden = !year.querySelector(".post:not([hidden])");
      }
      const empty = this.querySelector<HTMLElement>("[data-empty]");
      if (empty) empty.hidden = shown > 0;
      const status = this.querySelector("[data-status]");
      if (status) {
        const total = this.querySelectorAll(".post").length;
        status.textContent =
          shown === total ? "" : `${shown} of ${total} posts.`;
      }
    };

    // A view transition would freeze the header's blur, so posts just fade back
    // in.
    const hiddenBefore = this.querySelectorAll<HTMLElement>(".post[hidden]");
    change();
    for (const post of hiddenBefore) {
      if (post.hidden) continue;
      post.classList.remove("is-returning");
      void post.offsetWidth;
      post.classList.add("is-returning");
    }
  }
}

if (!customElements.get("blog-explorer")) {
  customElements.define("blog-explorer", BlogExplorer);
}
