"use client";

import { useEffect, useState } from "react";

export type ConsentCategory = "analytics" | "advertisement";

type Categories = Partial<Record<ConsentCategory, boolean>>;

type ConsentDetail = {
  accepted?: string[];
  categories?: Categories;
};

declare global {
  interface Window {
    getCkyConsent?: () => { categories?: Categories };
  }
}

const COOKIEYES_ID = process.env.NEXT_PUBLIC_COOKIEYES_CLIENT_ID;

function fromDetail(detail: ConsentDetail | undefined, category: ConsentCategory) {
  if (!detail) return null;
  if (Array.isArray(detail.accepted)) return detail.accepted.includes(category);
  if (detail.categories) return Boolean(detail.categories[category]);
  return null;
}

function fromCookieYes(category: ConsentCategory) {
  try {
    const consent = window.getCkyConsent?.();
    if (!consent?.categories) return null;
    return Boolean(consent.categories[category]);
  } catch {
    return null;
  }
}

/** True once CookieYes reports the category accepted. False with no CookieYes key, and until the visitor chooses. */
export function useCookieConsent(category: ConsentCategory) {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!COOKIEYES_ID) return;

    const apply = (value: boolean | null) => {
      if (value !== null) setAllowed(value);
    };

    const onConsent = (event: Event) => {
      apply(fromDetail((event as CustomEvent<ConsentDetail>).detail, category));
    };

    apply(fromCookieYes(category));
    document.addEventListener("cookieyes_banner_load", onConsent);
    document.addEventListener("cookieyes_consent_update", onConsent);
    return () => {
      document.removeEventListener("cookieyes_banner_load", onConsent);
      document.removeEventListener("cookieyes_consent_update", onConsent);
    };
  }, [category]);

  return allowed;
}
