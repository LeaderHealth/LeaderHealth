import type { Metadata } from "next";
import { resolveAffiliateAttribution } from "@/lib/affiliate/code";
import { campaignForCheckout } from "@/lib/affiliate/checkoutCampaign";
import { affiliateCodeFromCookies } from "@/lib/affiliate/store";
import { CheckoutCartSync } from "@/components/cart/CheckoutCartSync";
import { embeddedCheckoutSrc } from "@/lib/cart/storefrontCheckout";

export const metadata: Metadata = { title: "Checkout" };

type Props = {
  searchParams: Promise<{
    cart?: string;
    product?: string | string[];
    ref?: string | string[];
    utm_source?: string | string[];
    utm_campaign?: string | string[];
  }>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CheckoutPage({ searchParams }: Props) {
  const query = await searchParams;
  const queryCampaign = firstParam(query.utm_campaign);
  const attribution = resolveAffiliateAttribution(
    firstParam(query.ref), firstParam(query.utm_source), await affiliateCodeFromCookies(),
  );
  const ref = attribution.code ?? undefined;
  const campaign = await campaignForCheckout(ref, queryCampaign);
  const src = embeddedCheckoutSrc(query.product, ref, campaign);
  // When the patient separates a link from a different saved cart, do not
  // inherit a cookie-only referral or promotion from the other selection.
  const linkSrc = embeddedCheckoutSrc(
    query.product, attribution.update ? ref : undefined, queryCampaign ? campaign : null,
  );
  const fromCart = query.cart === "1";

  return (
    <section className="lh-checkout-page">
      <h1 className="sr-only">Checkout</h1>
      <CheckoutCartSync key={`${fromCart}:${src}`} src={src} linkSrc={linkSrc} fromCart={fromCart} />
    </section>
  );
}
