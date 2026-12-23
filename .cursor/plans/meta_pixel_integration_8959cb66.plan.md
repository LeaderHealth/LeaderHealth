---
name: Meta Pixel integration
overview: Add the Meta Pixel to general pages only, loaded after a visitor accepts advertising cookies in CookieYes. It sends page views and nothing else. Treatment, lab, article, category, search and checkout pages are never tracked. No Google Ads tag is installed.
todos:
  - id: meta-setup
    content: "In Meta: get the Pixel ID, turn Automatic advanced matching off, verify leaderhealth.clinic"
    status: completed
  - id: consent-hook
    content: Extract the CookieYes consent reader from Analytics.tsx into a shared hook that takes a category
    status: completed
  - id: pixel-component
    content: "Add MetaPixel.tsx: load after advertisement consent on allow-listed general pages only, manual PageView on route change, autoConfig and pushState off, no other events"
    status: completed
  - id: policy-env
    content: Add NEXT_PUBLIC_META_PIXEL_ID to .env.example and name the Meta Pixel in section 3 of the cookies policy
    status: completed
  - id: deploy-verify
    content: Add the Vercel variable for Preview and Production, push the build to staging, verify with Pixel Helper and Test events, then merge staging into main to go live
    status: completed
isProject: false
---

# Meta Pixel on leaderhealth.clinic

The Meta Pixel measures Facebook and Instagram ads only.

Nothing on the site loads the pixel today. GA4 and PostHog already load from [components/analytics/Analytics.tsx](components/analytics/Analytics.tsx) after CookieYes analytics consent. The pixel reads the advertising category the same way, on a much shorter list of pages.

## Google Ads: no tag

Google ads run without a tag on this site. Google Ads reports clicks, impressions and cost on its own side.

- **Why no tag:** Google's policy bars health advertisers from using their own visitor lists, and this plan sends no purchase data, so a tag would have little to report.
- **Keep GA4 unlinked from Google Ads** (GA4 → Admin → Product links → Google Ads links). A linked account can use GA4 data from treatment pages for advertising. I cannot see from the repo whether a link already exists.

## What is tracked

The pixel runs on an allow-list. A page that is not on the list is not tracked, so a new page added later stays untracked until someone adds it on purpose.

- **Tracked, page views only:**
  - `/` (home)
  - `/aboutus`
  - `/faq`
  - `/contact-us`
  - `/blogs` (the index, not the articles)
  - `/shop-all-products`
  - `/legal/[slug]`
- **Never tracked:**
  - `/products/[slug]` and `/labs/[slug]`
  - `/articles/[slug]`
  - `/shop-men-products`, `/shop-women-products`, `/energy-longevity`, `/advanced-peptides`
  - `/search`
  - `/checkout` and `/checkout/success`
  - `/admin` and `/affiliates`
- **Never sent:** add to cart, start checkout, purchase, product names or IDs, order details, search terms, or anything typed into a form.

## What this costs

- **No conversion data.** Meta cannot optimise ads toward carts, checkouts or purchases. Campaigns can optimise for link clicks or landing page views only.
- **Ads that land on a treatment page are not measured by the pixel.** The pixel does not load there, so the ad click is not tied to the visit. Ads Manager still counts the clicks on Meta's side. To get pixel data, point ads at the home page or `/shop-all-products`.
- **Retargeting audiences** contain visitors to general pages only.

## 1. You, in Meta

1. Done. The dataset is **Leader Health Pixel**, ID `782738067466710`. That is `NEXT_PUBLIC_META_PIXEL_ID`.
2. Done. **Automatic advanced matching** is off. The contact form and the footer newsletter form sit on tracked pages. Left on, this setting reads emails and phone numbers typed into them and sends hashed copies to Meta.
3. Done. `leaderhealth.clinic` is verified under Business settings → Brand safety → Domains, with a DNS TXT record in Cloudflare.

## 2. In this repo

- **New pixel component**, `components/analytics/MetaPixel.tsx`, mounted next to `<Analytics />` in [app/layout.tsx](app/layout.tsx).
  - Reads `NEXT_PUBLIC_META_PIXEL_ID`. A missing or non-numeric ID loads nothing.
  - Loads `fbevents.js` with `next/script` only when CookieYes reports the `advertisement` category accepted and the current page is on the allow-list. On a later decline it calls `fbq('consent', 'revoke')`.
  - Sets `fbq.disablePushState = true` and sends `PageView` itself on each route change to an allow-listed page. The script stays in memory after an in-site move to a product page; with this setting it sends nothing there.
  - Sets `fbq('set', 'autoConfig', false, id)` so the pixel does not collect button clicks and page metadata on its own.
  - No `<noscript>` tracking image. It cannot wait for consent.
  - The allow-list lives in one exported constant so the tracked pages are readable in one place.
- **Shared consent reader.** Move the CookieYes consent logic out of [components/analytics/Analytics.tsx](components/analytics/Analytics.tsx) into one small hook that takes a category name, so analytics and advertising read consent the same way.
- **No event calls** in the cart or checkout components. [components/cart/CartProvider.tsx](components/cart/CartProvider.tsx), [components/cart/SideCart.tsx](components/cart/SideCart.tsx) and [components/cart/EmbeddedCheckout.tsx](components/cart/EmbeddedCheckout.tsx) are not touched.
- **Env:** add `NEXT_PUBLIC_META_PIXEL_ID` to [.env.example](.env.example).
- **Cookies policy:** in section 3 of [lib/content/cookies-policy.ts](lib/content/cookies-policy.ts), add: "After you accept advertising Cookies, the Meta Pixel records page views on general pages of the Site, such as the home page. It does not load on treatment, lab, article, search, checkout, or admin pages." The existing promises about checkout and health-data pages stay as written and stay true.

## 3. CookieYes, Vercel and deploy

The work is committed on `staging` and reaches the live site through the usual pull request from `staging` into `main`.

1. Done. CookieYes lists `_fbp` and `_fbc` under **Advertisement** and the change is published.
2. Vercel → project `leaderhealth-platform` → **Settings → Environment Variables → Add**. Do this before the push, so the first staging build includes it.
   - Key: `NEXT_PUBLIC_META_PIXEL_ID`
   - Value: `782738067466710`
   - Environment: tick **Preview** and **Production**. If the project has its own Staging environment in that list, tick it too.
3. Build the plan on `staging`, commit, and push. Vercel builds the staging site with the pixel code and the variable.
   ```bash
   git add -A
   git commit -m "Add Meta Pixel on general pages after advertising consent"
   git push
   ```
4. Test on the staging address (section 4).
5. Open a pull request from `staging` into `main` and merge it. That merge is the go-live step: the Production build picks up the variable and the pixel starts loading on `leaderhealth.clinic` for visitors who accept advertising cookies.

Adding the Production variable early is safe. The variable does nothing until the pixel code is on `main`.

The pixel loads only after Accept on the cookie banner. CookieYes is registered to `leaderhealth.clinic`, and I have not confirmed that its banner appears on the staging address. If it does not, the consent checks in section 4 can only be completed on `leaderhealth.clinic` after the merge.

## 4. Verify, on the staging address and again on leaderhealth.clinic

Use the Meta Pixel Helper browser extension and Events Manager → Test events, in a private window.

- Decline the banner: no request to `connect.facebook.net`, no `_fbp` cookie.
- Accept on the home page: one `PageView`. Move to `/aboutus` with no reload: one more `PageView`.
- From the home page, click through to a product page, an article, `/search?q=test` and `/checkout`: no request to `facebook.com/tr` on any of them.
- Open a product page first, accept, then go to the home page: the `PageView` for home must not carry the product page address in its referrer field (`rl`). If it does, the component blanks the referrer before sending, or the page view is skipped when the previous page was not on the allow-list.
- Add a product to the cart from `/shop-all-products`: no event.
- Submit the contact form and the newsletter form: no pixel request.
- Decline after accepting: no further events.

## What still needs a legal read

Much less than before. Meta still learns that an identifiable person visited a health clinic's website, with no indication of which treatment. Counsel should confirm that a banner Accept covers that under the Washington and Nevada laws named in [lib/content/consumer-health-data-privacy.ts](lib/content/consumer-health-data-privacy.ts).
