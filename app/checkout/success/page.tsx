import { pageMetadata } from "@/lib/seo/metadata";
import { SuccessView } from "./SuccessView";

export const metadata = pageMetadata({ title: "Request received", path: "/checkout/success" });

export default function CheckoutSuccessPage() {
  return <SuccessView />;
}
