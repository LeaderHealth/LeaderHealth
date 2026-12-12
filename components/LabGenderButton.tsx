"use client";

import { useCart } from "@/components/cart/CartProvider";
import { cartItemFromLab } from "@/lib/cart/items";
import type { Lab } from "@/lib/content/products";

export function LabGenderButtons({ lab, compact = false }: { lab: Lab; compact?: boolean }) {
  const { addItem } = useCart();
  const size = compact ? "min-h-10 w-full flex-1 px-2 text-[13px]" : "min-h-[47px] px-6 text-[16px]";

  return (["Men", "Women"] as const).map((gender) => {
    const item = cartItemFromLab(lab, gender);
    const label = `For ${gender} · ${item.priceLabel}`;
    return (
      <button
        key={gender}
        type="button"
        aria-label={`Add ${lab.panelName} to cart: ${label}`}
        onClick={() => addItem(item)}
        className={`group relative inline-flex items-center justify-center overflow-hidden rounded-full bg-[#BB3141] py-2 font-sans font-semibold leading-tight text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#32120E] ${size}`}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-1/2 size-2 -translate-x-1/2 translate-y-full rounded-full bg-[#32120E] transition-transform duration-[400ms] ease-out group-hover:scale-[56] group-focus-visible:scale-[56] motion-reduce:transition-none"
        />
        <span className="relative">{label}</span>
      </button>
    );
  });
}
