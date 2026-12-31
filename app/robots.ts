import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo/schema";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/affiliates", "/checkout", "/api", "/search"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
