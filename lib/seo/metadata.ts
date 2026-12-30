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

export function pageMetadata({
  title,
  description,
  path,
  image,
}: {
  title?: string;
  description?: string;
  path: string;
  image?: string;
}): Metadata {
  const shareTitle = title ? `${title} · ${site.name}` : site.name;
  const shareDescription = description ?? site.description;
  const shareImage = image ? { url: image, alt: shareTitle } : defaultShareImage;

  return {
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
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
