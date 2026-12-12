import Link from "next/link";
import { PORTAL_URL, site } from "@/lib/content/site";

// Neither visiting this URL nor a previous tab receipt verifies the current order.
export function SuccessView() {
  return (
    <section className="relative bg-gradient-to-b from-[#d07a7c] to-[#a24b4e] pb-20 pt-32 text-white">
      <div className="mx-auto max-w-xl px-6">
        <div className="rounded-[28px] border border-white/25 bg-white/14 p-8 shadow-xl backdrop-blur-md">
          <h1 className="text-4xl md:text-5xl">Check your order status</h1>
          <p className="mt-4">
            We can’t verify an order or payment on this page. Before paying again, check your patient portal
            or <a className="underline" href={`mailto:${site.email}`}>contact support</a>.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={PORTAL_URL} className="rounded-[10px] bg-[#dcd4bd] px-5 py-3 text-xs font-medium tracking-[0.08em] text-ink">
              PATIENT PORTAL
            </a>
            <Link href="/" className="rounded-[10px] border border-white/30 px-5 py-3 text-xs font-medium tracking-[0.08em]">
              BACK HOME
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
