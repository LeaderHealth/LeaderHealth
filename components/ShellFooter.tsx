"use client";

import { usePathname } from "next/navigation";
import { hidesSiteChrome } from "@/lib/affiliate/dashboard-route";
import { Footer } from "./Footer";

export function ShellFooter() {
  const pathname = usePathname();
  if (pathname === "/checkout" || hidesSiteChrome(pathname)) return null;
  return <Footer />;
}
