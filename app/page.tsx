import { HomePage } from "@/components/HomePage";
import { JsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/lib/seo/metadata";
import { buildOrganizationSchema, buildWebSiteSchema } from "@/lib/seo/schema";

export const metadata = pageMetadata({ path: "/" });

export default function Home() {
  return (
    <>
      <JsonLd data={[buildOrganizationSchema(), buildWebSiteSchema()]} />
      <HomePage />
    </>
  );
}
