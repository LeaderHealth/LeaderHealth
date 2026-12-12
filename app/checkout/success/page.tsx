import type { Metadata } from "next";
import { SuccessView } from "./SuccessView";

export const metadata: Metadata = { title: "Check order status" };

export default function CheckoutSuccessPage() {
  return <SuccessView />;
}
