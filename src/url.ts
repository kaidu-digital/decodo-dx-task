export const SHOP_ORIGIN = "https://1dronas.lt";

/**
 * Key for matching product URLs: host + path, lower case, no www, no query or hash,
 * trailing slash. Relative URLs resolve against the shop.
 */
export function normalizeUrl(raw: string): string {
  const url = new URL(raw, SHOP_ORIGIN);
  let pathname = url.pathname;
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // keep the encoded form
  }
  if (!pathname.endsWith("/")) pathname += "/";
  return `${url.hostname.replace(/^www\./, "")}${pathname}`.toLowerCase();
}
