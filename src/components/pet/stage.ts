import type { Surface, World } from "./physics";

export class Stage implements World {
  readonly floor: Surface;
  private list: Surface[] = [];

  constructor(width = 1000, height = 600) {
    this.floor = { el: null, left: 0, right: width, top: height };
  }

  surfaces() {
    return this.list;
  }

  add(left: number, right: number, top: number) {
    const el = {} as Element;
    this.list = [...this.list, { el, left, right, top }];
    return el;
  }

  get(el: Element) {
    return this.list.find((o) => o.el === el);
  }

  scroll(dy: number) {
    this.list = this.list.map((o) => ({ ...o, top: o.top - dy }));
  }

  move(el: Element, to: Partial<Omit<Surface, "el">>) {
    this.list = this.list.map((o) => (o.el === el ? { ...o, ...to } : o));
  }

  remove(el: Element) {
    this.list = this.list.filter((o) => o.el !== el);
  }
}
