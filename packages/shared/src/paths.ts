/** Empty for the default site, like `/_pips` for the others. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** The address of one of the site's own files or endpoints. */
export function withBase(path: string): string {
  return BASE + path;
}

/** The address people see, for a path the server or the build sees. */
export function withoutBase(pathname: string): string {
  return pathname === BASE || pathname.startsWith(`${BASE}/`)
    ? pathname.slice(BASE.length) || "/"
    : pathname;
}
