"use client";

import { labs } from "@/lib/content/products";
import { cartItemFromLab } from "@/lib/cart/items";
import { useCart } from "@/components/cart/CartProvider";
import { useLabSex } from "@/components/LabSex";

const serif = {
  fontFamily: "var(--font-instrument-serif), Georgia, serif",
  fontStyle: "normal" as const,
  fontWeight: 400,
  letterSpacing: 0,
};

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="ml-1.5 h-3.5 w-3.5" fill="none" aria-hidden>
      <path
        d="M5 12h13M13.5 6.5 19 12l-5.5 5.5"
        stroke="currentColor"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GenderButton({ slug, gender, children }: { slug: string; gender: "Men" | "Women"; children: string }) {
  const { addItem } = useCart();
  const labSex = useLabSex();

  return (
    <button
      type="button"
      onClick={() => {
        const lab = labs.find((item) => item.slug === slug);
        if (!lab) return;
        labSex?.setSex(gender);
        addItem(cartItemFromLab(lab, gender));
      }}
      className="group relative inline-flex h-11 w-full min-w-0 flex-1 items-center justify-center overflow-hidden rounded-full bg-[#DF4452] font-sans text-[14px] font-semibold tracking-[-0.01em] text-[#F7F3F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#32120E]"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-1/2 size-2 -translate-x-1/2 translate-y-full rounded-full bg-[#32120E] transition-transform duration-[400ms] ease-out group-hover:scale-[56] group-focus-visible:scale-[56] motion-reduce:scale-100! motion-reduce:transition-none"
      />
      <span className="relative z-10 inline-flex items-center justify-center">
        <span>{children}</span>
        <span
          aria-hidden
          className="grid grid-cols-[0fr] opacity-0 transition-[grid-template-columns,opacity] duration-500 ease-[cubic-bezier(0.44,0,0.56,1)] group-hover:grid-cols-[1fr] group-hover:opacity-100 group-focus-visible:grid-cols-[1fr] group-focus-visible:opacity-100"
        >
          <span className="min-w-0 overflow-hidden">
            <ArrowIcon />
          </span>
        </span>
      </span>
    </button>
  );
}

export function CompleteLabHero({
  slug,
  price,
  name = "Complete Panel",
  description = "Energy, mood, and sex drive all rely on hormonal balance. This one-time Quest panel gives a streamlined assessment of your hormone health.",
}: {
  slug: string;
  price: string;
  name?: string;
  description?: string;
}) {
  return (
    <section
      className="flex items-center justify-center px-4 py-12 min-[810px]:px-8 min-[810px]:py-16 lg:px-10 lg:py-20"
      style={{
        background:
          "linear-gradient(307deg, rgb(243, 218, 218) 0%, rgb(238, 208, 210) 16%, rgb(222, 211, 189) 100%)",
      }}
    >
      <div className="mx-auto flex w-full max-w-[1100px] flex-col items-center gap-8 min-[810px]:flex-row min-[810px]:items-center min-[810px]:justify-center min-[810px]:gap-8 lg:gap-16">
        <article className="w-full max-w-[500px] rounded-[24px] bg-[#FFFCFA] px-5 py-6 shadow-[0_16px_40px_rgba(50,17,16,0.08)] min-[810px]:w-[430px] min-[810px]:max-w-none min-[810px]:px-6 min-[810px]:py-7 min-[1200px]:w-[500px] min-[1200px]:px-8 min-[1200px]:py-8">
          <p className="font-sans text-[12px] font-medium uppercase leading-none tracking-[0.14em] text-[#c45c66]">
            Diagnostic labs
          </p>

          <h1
            className="mt-3 font-serif text-[34px] leading-[1.05] text-[#2c1410] min-[810px]:text-[38px] min-[1200px]:text-[44px]"
            style={serif}
          >
            {name}
          </h1>
          <p className="mt-3 font-sans text-[14px] leading-[1.45] text-[#4a3330] min-[1200px]:text-[15px]">
            {description}
          </p>

          <div className="mt-5 border-t border-[#eadfd8] pt-5">
            <div>
              <p className="font-serif text-[28px] leading-none text-[#2c1410] min-[1200px]:text-[32px]" style={serif}>
                {price}
              </p>
              <p className="mt-2 font-sans text-[12px] leading-none text-[#6d5a56] min-[1200px]:text-[13px]">
                HSA / FSA eligible
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-[18px] bg-[#F6F1EE] px-4 py-4">
            <p className="font-sans text-[14px] font-semibold leading-snug text-[#2c1410]">
              Sex assigned at birth
            </p>
            <p className="mt-1 font-sans text-[13px] leading-[1.45] text-[#6d5a56]">
              This matches the biomarkers and reference ranges for this panel.
            </p>
            <div className="mt-3.5 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
              <GenderButton slug={slug} gender="Men">For men</GenderButton>
              <GenderButton slug={slug} gender="Women">For women</GenderButton>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
