import { notFound } from "next/navigation";
import { getProduct, presentListedProduct, products } from "@/lib/content/products";
import { faqsForProduct } from "@/lib/content/faqs";
import { ProductHero } from "@/components/ProductHero";
import { PriceCompare } from "@/components/PriceCompare";
import { ProductVariants } from "@/components/ProductVariants";
import { SiteTestimonials } from "@/components/TestimonialsVideoSection";
import { ArticleLibrary } from "@/components/ArticleLibrary";
import { FaqDropdownItems } from "@/components/PeptidesFaq";
import { ProductSignupPrompt } from "@/components/ProductSignupPrompt";
import { WomenHormoneTherapy } from "@/components/WomenHormoneTherapy";
import { WomenComboTroches } from "@/components/WomenComboTroches";
import { MenComboTroches } from "@/components/MenComboTroches";
import { IntimacyBlend } from "@/components/IntimacyBlend";
import { JsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/lib/seo/metadata";
import { buildProductPageSchema } from "@/lib/seo/schema";
import { isSectionVisible } from "@/lib/content/visibility";
import type { Metadata } from "next";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return products.filter((product) => product.listed !== false).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product || product.listed === false) notFound();
  if (slug === "women-hormone-therapy") {
    return pageMetadata({
      title: "Hormone Therapy for Women (HRT) Online",
      description:
        "Lab-guided HRT to support comfort through perimenopause and menopause. Licensed providers, ongoing monitoring, treatment tailored to your labs.",
      path: `/products/${slug}`,
      image: product.image,
    });
  }
  return pageMetadata({
    title: product?.seoTitle ?? product?.name ?? "Treatment",
    description: product.description || product.tagline,
    path: `/products/${slug}`,
    image: product.image,
  });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product || product.listed === false) notFound();

  const faqs = product.faqs ?? faqsForProduct(slug);
  const visibleProduct = presentListedProduct(product);
  const structuredData = <JsonLd data={buildProductPageSchema(visibleProduct, faqs)} />;

  if (slug === "women-hormone-therapy") {
    return (
      <>
        {structuredData}
        <WomenHormoneTherapy />
        <SiteTestimonials />
        <section className="bg-white px-6 py-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-left font-sans text-[40px] leading-[1.1] font-medium !tracking-[-0.04em] text-[#331110]">
              FAQ: We&apos;ve Got <span className="font-serif-italic !tracking-[-0.04em] text-[#e43d4e]">Answers</span>.
            </h2>
            <div className="mt-[26px]">
              <FaqDropdownItems items={faqs} />
            </div>
          </div>
        </section>
        <ProductSignupPrompt />
        <ArticleLibrary
          slugs={[
            "semaglutide-vs-tirzepatide-comparison-guide",
            "recovery-peptides-anti-doping-sourcing-guide",
            "low-libido-in-women-causes-evaluation-guide",
          ]}
        />
      </>
    );
  }

  if (slug === "men-sexual-health-combo-troches") {
    return (
      <>
        {structuredData}
        <MenComboTroches />
        <SiteTestimonials />
        <section className="bg-white px-6 py-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-left font-sans text-[40px] leading-[1.1] font-medium !tracking-[-0.04em] text-[#331110]">
              FAQ: We&apos;ve Got <span className="font-serif-italic !tracking-[-0.04em] text-[#e43d4e]">Answers</span>.
            </h2>
            <div className="mt-[26px]">
              <FaqDropdownItems items={faqs} />
            </div>
          </div>
        </section>
        <ProductSignupPrompt />
        <ArticleLibrary
          slugs={[
            "semaglutide-vs-tirzepatide-comparison-guide",
            "recovery-peptides-anti-doping-sourcing-guide",
            "low-libido-in-women-causes-evaluation-guide",
          ]}
        />
      </>
    );
  }

  if (slug === "intimacy-blend-(pt-141-oxytocin-tadalafil)") {
    return (
      <>
        {structuredData}
        <IntimacyBlend />
        <SiteTestimonials />
        <section className="bg-white px-6 py-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-left font-sans text-[40px] leading-[1.1] font-medium !tracking-[-0.04em] text-[#331110]">
              FAQ: We&apos;ve Got <span className="font-serif-italic !tracking-[-0.04em] text-[#e43d4e]">Answers</span>.
            </h2>
            <div className="mt-[26px]">
              <FaqDropdownItems items={faqs} />
            </div>
          </div>
        </section>
        <ProductSignupPrompt />
        <ArticleLibrary
          slugs={[
            "semaglutide-vs-tirzepatide-comparison-guide",
            "recovery-peptides-anti-doping-sourcing-guide",
            "low-libido-in-women-causes-evaluation-guide",
          ]}
        />
      </>
    );
  }

  if (slug === "women-sexual-health-combo-troches") {
    return (
      <>
        {structuredData}
        <WomenComboTroches />
        <SiteTestimonials />
        <section className="bg-white px-6 py-16">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-left font-sans text-[40px] leading-[1.1] font-medium !tracking-[-0.04em] text-[#331110]">
              FAQ: We&apos;ve Got <span className="font-serif-italic !tracking-[-0.04em] text-[#e43d4e]">Answers</span>.
            </h2>
            <div className="mt-[26px]">
              <FaqDropdownItems items={faqs} />
            </div>
          </div>
        </section>
        <ProductSignupPrompt />
        <ArticleLibrary
          slugs={[
            "semaglutide-vs-tirzepatide-comparison-guide",
            "recovery-peptides-anti-doping-sourcing-guide",
            "low-libido-in-women-causes-evaluation-guide",
          ]}
        />
      </>
    );
  }

  return (
    <>
      {structuredData}
      <ProductHero product={visibleProduct} />
      {product.compare !== false && isSectionVisible("price-compare") && <PriceCompare />}
      <SiteTestimonials />
      {(visibleProduct.variants?.length ?? 0) > 1 && <ProductVariants product={visibleProduct} />}
      <section className="bg-white px-6 py-16">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-left font-sans text-[40px] leading-[1.1] font-medium !tracking-[-0.04em] text-[#331110]">
            FAQ: We&apos;ve Got <span className="font-serif-italic !tracking-[-0.04em] text-[#e43d4e]">Answers</span>.
          </h2>
          <div className="mt-[26px]">
            <FaqDropdownItems items={faqs} />
          </div>
        </div>
      </section>
      <ProductSignupPrompt />
      <ArticleLibrary
        slugs={[
          "semaglutide-vs-tirzepatide-comparison-guide",
          "recovery-peptides-anti-doping-sourcing-guide",
          "low-libido-in-women-causes-evaluation-guide",
        ]}
      />
    </>
  );
}
