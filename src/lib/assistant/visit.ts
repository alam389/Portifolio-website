const SESSION_KEY = "assistant-session";
const SOURCE_KEY = "assistant-source";

export interface Source {
  referrer: string | null;
  utmSource: string | null;
}

export function referrerDomain(referrer: string, ownHost: string): string | null {
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    return host && host !== ownHost.replace(/^www\./, "") ? host : null;
  } catch {
    return null;
  }
}

export const UTM_TOKEN = /^[\w.-]{1,50}$/;

export function utmSource(search: string): string | null {
  const value = new URLSearchParams(search).get("utm_source")?.trim();
  return value && UTM_TOKEN.test(value) ? value.toLowerCase() : null;
}

function stored<T>(key: string, make: () => T): T {
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return JSON.parse(saved) as T;
    const value = make();
    sessionStorage.setItem(key, JSON.stringify(value));
    return value;
  } catch {
    return make();
  }
}

export const sessionId = () => stored(SESSION_KEY, () => crypto.randomUUID());

export const visitSource = () =>
  stored<Source>(SOURCE_KEY, () => ({
    referrer: referrerDomain(document.referrer, location.hostname),
    utmSource: utmSource(location.search),
  }));
