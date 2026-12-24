export function startersFor(path: string, byPage: Record<string, string[]>, general: string[]): string[] {
  for (let p = path.replace(/\/+$/, ""); p; p = p.slice(0, p.lastIndexOf("/"))) {
    if (Object.hasOwn(byPage, p)) return byPage[p];
  }
  return general;
}
