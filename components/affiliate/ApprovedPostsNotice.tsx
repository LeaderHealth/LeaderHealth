"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { TimedNotice } from "@/components/affiliate/TimedNotice";

const changeEvent = "lh-approved-notice";

function storageKey(code: string) {
  return `lh-dismissed-approved-posts:${code}`;
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(changeEvent, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(changeEvent, onStoreChange);
  };
}

export function ApprovedPostsNotice({ code, ids, message }: { code: string; ids: string[]; message: string }) {
  const signature = [...ids].sort().join(",");
  const key = storageKey(code);
  const dismissed = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key),
    () => signature,
  );
  if (dismissed === signature) return null;

  function dismiss() {
    window.localStorage.setItem(key, signature);
    window.dispatchEvent(new Event(changeEvent));
  }

  return (
    <TimedNotice message={message} tone="plain" ms={10000} onDismiss={dismiss} className="mt-4 max-w-2xl">
      {message}{" "}
      <Link href="/affiliates/posts" className="font-medium underline underline-offset-4">
        Open posts
      </Link>
    </TimedNotice>
  );
}
