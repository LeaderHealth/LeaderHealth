"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isMetaPixelPage, metaPixelId, referrerIsShareable } from "@/lib/analytics/metaPixel";
import { useCookieConsent } from "./useCookieConsent";

type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState: boolean;
  allowDuplicatePageViews: boolean;
  instance?: { configsLoaded?: Record<string, boolean> };
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const PIXEL_ID = metaPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
let pixel: Fbq | null = null;
let revoked = false;
let lastPage = "";

function startPixel(id: string) {
  if (pixel) return pixel;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  // Left on, the pixel sends its own page view on every in-site move,
  // including to product and checkout pages.
  fbq.disablePushState = true;
  // Without this the pixel drops every PageView after the first in a visit.
  fbq.allowDuplicatePageViews = true;
  window.fbq = fbq;
  window._fbq = fbq;
  // Stops the pixel collecting button clicks and page metadata on its own.
  fbq("set", "autoConfig", false, id);
  fbq("init", id);
  pixel = fbq;
  return fbq;
}

/**
 * An event sent before the pixel has its settings waits in a queue and reports
 * the address at the time it leaves, which may be a later, untracked page.
 */
function pixelReady(fbq: Fbq, id: string) {
  const loaded = fbq.instance?.configsLoaded;
  return loaded?.[id] === true && loaded.global_config === true;
}

export function MetaPixel() {
  const pathname = usePathname();
  const consent = useCookieConsent("advertisement");
  const track =
    Boolean(PIXEL_ID) &&
    consent &&
    isMetaPixelPage(pathname) &&
    referrerIsShareable(document.referrer, window.location.origin);

  useEffect(() => {
    if (!PIXEL_ID) return;

    if (!consent) {
      lastPage = "";
      if (pixel && !revoked) {
        pixel("consent", "revoke");
        revoked = true;
      }
      return;
    }
    if (!track) {
      lastPage = "";
      return;
    }

    const id = PIXEL_ID;
    const fbq = startPixel(id);
    if (revoked) {
      fbq("consent", "grant");
      revoked = false;
    }
    if (lastPage === pathname) return;

    let tries = 0;
    const send = () => {
      if (!pixelReady(fbq, id)) return ++tries > 100;
      // The pixel reads the address as it sends. A hash can name an FAQ question.
      if (window.location.pathname !== pathname || window.location.hash) return true;
      lastPage = pathname;
      fbq("track", "PageView");
      return true;
    };

    if (send()) return;
    const timer = window.setInterval(() => {
      if (send()) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [consent, pathname, track]);

  if (!track) return null;

  return <Script src="https://connect.facebook.net/en_US/fbevents.js" strategy="afterInteractive" />;
}
