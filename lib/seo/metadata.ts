import type { Metadata } from "next";
import { site } from "@/lib/content/site";
import { siteOrigin } from "@/lib/seo/schema";

export const defaultShareImage = {
  url: "/images/contact-hero.jpg",
  width: 1024,
  height: 764,
  alt: "Leader Health clinician on a call",
};

export function siteMetadataBase() {
  return new URL(siteOrigin());
}

export function clipMetaDescription(text: string, max = 160) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;

  const sliced = cleaned.slice(0, max);
  const sentenceEnd = Math.max(sliced.lastIndexOf(". "), sliced.lastIndexOf("? "), sliced.lastIndexOf("! "));
  if (sentenceEnd >= 70) return sliced.slice(0, sentenceEnd + 1);

  const lastSpace = sliced.lastIndexOf(" ");
  const clipped = sliced.slice(0, lastSpace > 0 ? lastSpace : max).replace(/[,:;–-]+$/, "");
  return `${clipped}…`;
}

export function pageMetadata({
  title,
  description,
  path,
  image,
  robots,
}: {
  title?: string;
  description?: string;
  path: string;
  image?: string;
  robots?: Metadata["robots"];
}): Metadata {
  const shareTitle = title ? `${title} · ${site.name}` : site.name;
  const shareDescription = description ? clipMetaDescription(description) : site.description;
  const shareImage = image ? { url: image, alt: shareTitle } : defaultShareImage;

  return {
    ...(title ? { title } : {}),
    ...(description ? { description: shareDescription } : {}),
    ...(robots ? { robots } : {}),
    alternates: {
      canonical: path,
    },
    openGraph: {
      title: shareTitle,
      description: shareDescription,
      url: path,
      siteName: site.name,
      locale: "en_US",
      type: "website",
      images: [shareImage],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: shareDescription,
      images: [shareImage.url],
    },
  };
}
