import type { MetadataRoute } from "next";
import { legalPages } from "@/lib/content/legal";
import { labs, productsFor } from "@/lib/content/products";
import { isPublicHref } from "@/lib/content/visibility";
import { absoluteUrl } from "@/lib/seo/schema";

const marketingPaths = [
  "/",
  "/shop-all-products",
  "/shop-men-products",
  "/shop-women-products",
  "/faq",
  "/aboutus",
  "/contact-us",
  "/blogs",
  "/advanced-peptides",
  "/energy-longevity",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    ...marketingPaths.filter((path) => isPublicHref(path)),
    ...productsFor().map((product) => `/products/${product.slug}`),
    ...labs.map((lab) => `/labs/${lab.slug}`),
    ...legalPages.map((page) => `/legal/${page.slug}`),
  ];

  return paths.map((path) => ({ url: absoluteUrl(path) }));
}
