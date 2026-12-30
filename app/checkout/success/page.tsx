import { pageMetadata } from "@/lib/seo/metadata";
import { SuccessView } from "./SuccessView";

export const metadata = pageMetadata({
  title: "Request received",
  path: "/checkout/success",
  robots: { index: false, follow: false },
});

export default function CheckoutSuccessPage() {
  return <SuccessView />;
}
