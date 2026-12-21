/**
 * The only pages where the Meta Pixel may send a page view. A page that is not
 * listed here is never tracked, so a new page stays off until it is added.
 * Treatment, lab, article, category, search, checkout, admin and affiliate
 * pages must not be added: their address tells Meta about a health interest.
 */
export const META_PIXEL_PAGES: readonly string[] = [
  "/",
  "/aboutus",
  "/faq",
  "/contact-us",
  "/blogs",
  "/shop-all-products",
];

/** Each legal page, such as /legal/privacy-policy. */
const LEGAL_PAGE = /^\/legal\/[^/]+$/;

export function isMetaPixelPage(pathname: string) {
  return META_PIXEL_PAGES.includes(pathname) || LEGAL_PAGE.test(pathname);
}

export function metaPixelId(value: string | undefined) {
  const id = value?.trim() ?? "";
  return /^\d{10,20}$/.test(id) ? id : null;
}

/**
 * The pixel sends the document referrer with every page view. A referrer on
 * this site is safe to send only when it is itself a tracked page.
 */
export function referrerIsShareable(referrer: string, origin: string) {
  if (!referrer) return true;
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return false;
  }
  return url.origin !== origin || isMetaPixelPage(url.pathname);
}
