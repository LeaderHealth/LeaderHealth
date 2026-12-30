import { SearchPage } from "@/components/SearchPage";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata = pageMetadata({
  title: "Search",
  path: "/search",
  robots: { index: false, follow: false },
});

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const initialQuery = Array.isArray(q) ? (q[0] ?? "") : (q ?? "");

  return <SearchPage initialQuery={initialQuery} />;
}
