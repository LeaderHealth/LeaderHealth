---
name: Leader Health SEO audit
overview: Audit ChatGPT’s SEO advice against the live Leader Health site, then list the technical SEO work we can start now in this repo and the Search Console steps that sit outside the code.
todos:
  - id: audit-complete
    content: Deliver the SEO audit against ChatGPT's recommendations
    status: pending
  - id: crawl-files
    content: Add app/robots.ts and app/sitemap.ts for currently public pages only
    status: pending
  - id: canonicals-og
    content: Add metadataBase, canonicals, and basic Open Graph tags using https://leaderhealth.clinic
    status: pending
  - id: page-metadata
    content: Give public marketing, product, lab, and legal pages unique titles and descriptions from existing copy
    status: pending
  - id: noindex-utility
    content: Set noindex on checkout, checkout success, and search
    status: pending
  - id: search-console
    content: After deploy, verify leaderhealth.clinic in Search Console and submit the sitemap
    status: pending
isProject: false
---

# Leader Health SEO audit

ChatGPT’s answer is directionally useful, but it audited the wrong domain. The live site is [https://leaderhealth.clinic](https://leaderhealth.clinic). `myleaderhealth.com` is the email domain, not the website. When someone searches “Leader Health,” Google already returns `leaderhealth.clinic`.

## What ChatGPT got right

- Showing up for “Leader Health” is branded SEO. It means Google indexed the brand, not that the site ranks for service searches.
- Non-branded searches such as “online weight loss clinic” or “testosterone therapy online” are a different, harder problem.
- An SEO script is not the missing piece. Rankings depend on pages, copy, technical setup, content, and authority.
- Google Search Console is the right tool for queries, indexing, and crawl issues. Google Analytics is already on the site for on-site behavior.
- Healthcare SEO is YMYL, so medical review, disclosures, and trust signals matter.
- Ads and organic search are separate. Ads do not directly raise organic rankings.

## What we already do

- **Branded indexing:** Google currently returns the homepage, About, FAQ, shop, and contact pages on `leaderhealth.clinic`.
- **Titles:** Root title is `Leader Health`. Inner pages use `%s · Leader Health`. Semaglutide and Tirzepatide already have stronger titles such as “Compounded Semaglutide Weight Loss.”
- **Sitewide description:** Present on every page, but it is the same homepage sentence almost everywhere.
- **JSON-LD:** Home has Organization and WebSite schema. Product and lab pages have Product, breadcrumbs, and FAQ schema. Shop and FAQ pages have collection/FAQ schema.
- **On-page structure:** Public pages have H1s, product names, FAQs, internal shop links, and image alt text on the main product and homepage images.
- **Trust basics:** About, FAQ, contact, legal pages, clinician review language on articles, address, phone, and compounding disclosures exist.
- **Analytics:** GA4 and PostHog load after cookie consent. That is not Search Console.
- **Hidden noindex for private areas:** Affiliate and admin pages already set `noindex, nofollow`.

## What we are not doing

- **Search Console verification** is not in the site code. We cannot see from this repo whether the property is already verified in Google.
- **`robots.txt` and `sitemap.xml` both 404** on production.
- **Canonical URLs are missing.** ChatGPT’s example used `myleaderhealth.com/weight-loss`; the real routes are like `/products/weight-loss-semaglutide`.
- **Open Graph / Twitter tags are missing.**
- **Most pages reuse one meta description.** Product pages have unique on-page copy, but Google is usually given the homepage description.
- **Checkout and search are indexable.** Those are weak search-result pages.
- **Keyword-targeted titles are only partly done.** NAD+, Testosterone Cypionate, Enclomiphene, and the lab pages still use the short product name.
- **ChatGPT’s keyword map does not match the live catalog.** There is no public women’s HRT page, Tadalafil page, NAD+ nasal spray page, or separate men’s/women’s shop right now. Those URLs 404.
- **The blog program ChatGPT recommends already exists in the repo, but it is turned off.** `/blogs` and `/articles/*` 404, including pieces like the semaglutide vs tirzepatide guide and the TRT guide. Article pages already have medical-review language and BlogPosting schema, but Google cannot use them while they are hidden.
- **Homepage H1 is brand-led:** “Become the strongest version of yourself.” That helps branded search more than “online telehealth clinic.”
- **Keyword research, backlinks, and ranking for competitive non-branded terms** are not something the current site setup can prove. That needs Search Console data and time.

## Should we do the missing work?

Yes for the technical basics. Sitemap, robots.txt, canonicals, unique titles/descriptions, and keeping checkout/search out of the index are standard and low-risk. They help Google crawl and understand the pages we already publish. They will not, by themselves, make Leader Health rank for “online weight loss clinic.”

Yes for Search Console, as a dashboard task. That is how we would see whether Google is indexing product pages and which queries already bring people in.

Maybe for republishing Learn articles. The content and medical-review framing are already built, and that is the closest match to ChatGPT’s “SEO blogs” advice. Turning them back on is a content decision, not just an SEO toggle.

Not as a first step: rewriting every H1 around unverified keywords, buying SEO tools, or expecting non-branded healthcare rankings in a few weeks. ChatGPT itself said those keywords were suggestions, and competitive healthcare terms can take months.

## Can we do it?

- **In this repo:** sitemap, robots.txt, canonicals, metadata, noindex rules, and republishing hidden pages.
- **Outside this repo:** Search Console verification, sitemap submission, keyword research, and backlink/authority work.
- **Not guaranteed by code:** ranking for non-branded service searches.

## What we can do now

Start with the technical work that matches pages Google can already reach. Do not republish hidden catalog or Learn pages as part of this first pass.

### 1. Publish crawl files

Add Next.js metadata routes, using the existing origin helper in [`lib/seo/schema.ts`](lib/seo/schema.ts) (`siteOrigin()` / `absoluteUrl()`).

- [`app/robots.ts`](app/robots.ts): allow `/`, disallow `/admin`, `/affiliates`, `/checkout`, `/api`, and `/search`. Point crawlers at `https://leaderhealth.clinic/sitemap.xml`.
- [`app/sitemap.ts`](app/sitemap.ts): list only currently public URLs:
  - `/`, `/shop-all-products`, `/faq`, `/aboutus`, `/contact-us`
  - the 5 public products from `publicProductSlugs` in [`lib/content/products.ts`](lib/content/products.ts)
  - `/labs/labs-complete-panel`, `/labs/labs-advance-panel`
  - public `/legal/[slug]` pages from [`lib/content/legal.ts`](lib/content/legal.ts)

Leave out hidden routes (`/blogs`, `/articles/*`, `/shop-men-products`, `/shop-women-products`, `/advanced-peptides`, `/energy-longevity`), unlisted products, checkout, search, affiliate, and admin.

### 2. Add canonicals and share tags

In [`app/layout.tsx`](app/layout.tsx):

- Set `metadataBase` to `https://leaderhealth.clinic`, with the same `NEXT_PUBLIC_SITE_URL` override already used by JSON-LD.
- Add default Open Graph and Twitter fields from `site.name` and `site.description`.

Then set `alternates.canonical` on each public page to its real path, for example `/products/weight-loss-semaglutide`. Use the actual Next routes. Do not use ChatGPT’s illustrative `myleaderhealth.com/weight-loss` URLs.

### 3. Give public pages their own titles and descriptions

Keep the existing title template. Write descriptions from copy already on the page, not new keyword-stuffed claims.

- Homepage can keep the current site description.
- [`app/aboutus/page.tsx`](app/aboutus/page.tsx), [`app/faq/page.tsx`](app/faq/page.tsx), [`app/contact-us/page.tsx`](app/contact-us/page.tsx), [`app/shop-all-products/page.tsx`](app/shop-all-products/page.tsx): add a unique description.
- Product pages in [`app/products/[slug]/page.tsx`](app/products/[slug]/page.tsx): use `product.description` or `product.tagline`. Add `seoTitle` for NAD+, Testosterone Cypionate, and Enclomiphene, in the same style as the existing Semaglutide and Tirzepatide titles.
- Lab pages in [`app/labs/[slug]/page.tsx`](app/labs/[slug]/page.tsx): add a description from the lab copy.
- Legal pages in [`app/legal/[slug]/page.tsx`](app/legal/[slug]/page.tsx): use the legal title plus a short description from the page intro or first section.

Do not change homepage or product H1s in this pass.

### 4. Keep utility pages out of search results

Set `robots: { index: false, follow: false }` on:

- [`app/checkout/page.tsx`](app/checkout/page.tsx)
- [`app/checkout/success/page.tsx`](app/checkout/success/page.tsx)
- [`app/search/page.tsx`](app/search/page.tsx)

Affiliate and admin pages already do this.

### 5. Search Console, after the code is live

This cannot be finished from the repo alone:

- Open [Google Search Console](https://search.google.com/search-console) and verify `leaderhealth.clinic`. Domain verification is a DNS TXT record. If a URL-prefix property is used instead, add the HTML tag or file Google gives you.
- Submit `https://leaderhealth.clinic/sitemap.xml`.
- Use URL Inspection on the homepage and one product page.
- After a few days, check which queries already bring impressions. That is the real keyword list, not ChatGPT’s suggested terms.

### Leave for later

- Republishing `/blogs` and `/articles/*`
- Turning hidden products or men’s/women’s shops back on
- Rewriting H1s around non-branded keywords
- Paid keyword tools, backlink campaigns, and Google Ads

### How to verify the first pass

- `/robots.txt` and `/sitemap.xml` return 200 and list only public URLs
- View-source on the homepage and Semaglutide page shows a canonical, unique description, and Open Graph tags
- `/checkout` and `/search` include `noindex`
- Hidden pages still 404

## Bottom line

We are already doing branded SEO, titles, some product-specific titles, structured data, H1s, FAQs, and trust pages. We are not doing the crawl files, canonicals, unique descriptions, or Search Console workflow ChatGPT listed. The blog content it recommends is written but currently unpublished. The work we can start now is technical SEO for the pages that are already public, then Search Console after deploy.
