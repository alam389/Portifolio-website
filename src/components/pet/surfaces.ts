import type { Surface, World } from "./physics";

const PLATFORMS = [
  "body > aside",
  "body > nav",
  "main h1",
  "main h2",
  "main img",
  "main figure",
  "main > footer",
  "[data-pet-platform]",
].join(", ");

const REFRESH_MS = 500;

export interface PageSurfaces extends World {
  readonly floor: Surface;
  surfaces(): Surface[];
  dispose(): void;
}

export function trackSurfaces(minWidth: () => number): PageSurfaces {
  const floor: Surface = { el: null, left: 0, right: innerWidth, top: innerHeight };
  let platforms: Element[] = [];
  let list: Surface[] = [];
  let measuredAt = -Infinity;
  let dirty = true;

  const onScroll = () => {
    dirty = true;
  };
  const onResize = () => {
    dirty = true;
    floor.right = innerWidth;
    floor.top = innerHeight;
  };
  addEventListener("scroll", onScroll, { passive: true, capture: true });
  addEventListener("resize", onResize);

  return {
    floor,
    surfaces() {
      const now = performance.now();
      const stale = now - measuredAt > REFRESH_MS;
      if (!dirty && !stale) return list;
      if (stale) {
        platforms = [...document.querySelectorAll(PLATFORMS)].filter(
          (p) => !p.closest("[data-pet-ignore]"),
        );
      }
      const min = minWidth();
      list = platforms.flatMap((el) => {
        const r = el.getBoundingClientRect();
        return r.width >= min ? [{ el, left: r.left, right: r.right, top: r.top }] : [];
      });
      measuredAt = now;
      dirty = false;
      return list;
    },
    dispose() {
      removeEventListener("scroll", onScroll, { capture: true });
      removeEventListener("resize", onResize);
    },
  };
}
