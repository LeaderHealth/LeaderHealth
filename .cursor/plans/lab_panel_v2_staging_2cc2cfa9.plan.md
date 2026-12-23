---
name: Lab panel v2 staging
overview: Put the four Quest v2 lab panels on lab-panels-v2 and test them there. staging and main keep selling today’s panels until that branch is merged. There is no feature switch. Merging the branch is what makes the new labs appear.
todos:
  - id: create-branch
    content: Cut lab-panels-v2 from the current staging tip and make every v2 lab change only on that branch. Do not commit it to staging, merge it, push it to origin/staging, or deploy it.
    status: completed
  - id: stage-ids
    content: On lab-panels-v2, point the panel buttons and cart at the four v2 Quest ids. Leave the Products-tab aliases untouched. Do not add a feature switch.
    status: completed
  - id: cart-notice
    content: On lab-panels-v2, rewrite superseded lab ids in saved carts and old checkout links to the matching v2 id and show the panel changes before payment. Keep historical ids classified as labs without rewriting orders.
    status: completed
  - id: launch-copy
    content: On lab-panels-v2, update both panel pages, sex-specific biomarkers, FAQ, and every 64/100 claim, and take the phone images with baked-in counts off the pages.
    status: completed
  - id: state-blocks
    content: Add the lab deny list and enforce it server-side before a lab order. Portal exclusions cover only NY, NJ, RI, HI, and PR. GU, VI, AS, and MP are not in the portal picker, so this repo rejects those codes itself.
    status: completed
  - id: verify-links
    content: Verify each staging link for panel, sex, price, form, and Quest Labs-tab mapping, and report the DHEA-S / testosterone dependency separately before launch.
    status: completed
isProject: false
---

# Stage four Quest lab panels

Stephen wants four new Quest panels prepared and tested, while the public site keeps selling the panels it sells today. The four proposed checkout links are for review only until he says to go live.

## Where the work lives

All of this work goes on a new branch, `lab-panels-v2`, cut from the current `staging` tip. Nothing in this change is committed on `staging` or `main`.

- Do not merge `lab-panels-v2` into `staging`.
- Do not push it onto `origin/staging`.
- Do not deploy it, including to the staging site.
- Leave the existing uncommitted Meta Pixel plan edit on `staging` out of this branch.

The branch is the holding place. There is no `LAB_PANEL_V2_LIVE` switch. On `lab-panels-v2`, the site sells the new panels, so the branch can be tested as the launch version. `staging` and `main` keep selling today’s panels until this branch is merged. Merge into `staging` only after Stephen has reviewed the four links and the state blocks, and only when you ask. Promoting `staging` to `main` is a later step.

## What the note is asking for

The cart already sends Gen Health’s Labs `clientProductId` as `/checkout?product={clientProductId}`. Sex is not a separate page. Both panel pages share one URL, and the Men / Women buttons pick the id.

- Complete Men, $179. Live id `lab-quest-a530dda9-complete-lab-panel-men`. Staged id `lab-quest-a530dda9-complete-lab-panel-men-v2`.
- Complete Women, $179. Live id `lab-junction-a530dda9-complete-panel-mktg-women`. Staged id `lab-quest-a530dda9-complete-lab-panel-women-v2`. This moves women from Junction to Quest.
- Advanced Men, $399. Live id `lab-junction-a530dda9-advanced-panel-mktg-men`. Staged id `lab-quest-a530dda9-advanced-lab-panel-men-v2`.
- Advanced Women, $399. Live id `lab-junction-a530dda9-advanced-panel-mktg-women`. Staged id `lab-quest-a530dda9-advanced-lab-panel-women-v2`.

Leave the inactive legacy entries under Products alone. In this repo those are the four alias keys in [`lib/content/products.ts`](lib/content/products.ts) (`prod_2ffa3e2c3529d51fdc902bb9`, `MOm8K4PW2aanX9qiz35M`, `o5OqsW4Mva0AhsKMq5E2`, `1IMJ6w6iDS0IiHYGDTWP`). Do not retarget them and do not create v2 rows on the Products tab. New panels belong on the Labs tab only. [`lib/genhealth/catalog.ts`](lib/genhealth/catalog.ts) already ignores a Products-tab duplicate when the same panel exists under Labs.

Prior paid orders stay on whatever id Gen Health stored. This site never rewrites an order’s `clientProductId`. Saved carts are different: before payment, replace a superseded lab id with the matching v2 id and show what changed on the panel.

At launch, not before:

- Remove IGF-1 and Free T3 from Complete. Keep both on Advanced.
- Remove MMA, amylase, and lipase from Advanced, and AMH for women.
- Show PSA only for men and progesterone only for women.
- Remove every “64” and “100” biomarker claim, including the phone images that have those counts baked in, until the counts are confirmed. Do not invent a replacement number.
- Replace the annual-panel / 6-month recheck and clinician-review FAQ with a one-time Quest draw and results in the portal. No routine consultation is included.
- Refuse labs for NY, NJ, RI, HI, PR, GU, VI, AS, and MP before checkout and before the Quest order is created. The portal state picker can exclude only NY, NJ, RI, HI, and PR. GU, VI, AS, and MP are not in that picker, so this repo rejects those four codes on its own.

Confirm treatment-lab dependencies separately. Do not change testosterone or other therapy products in this pass. DHEA-S is on the Advanced list only; it is not on Complete, and no therapy currently requires a specific lab id before payment.

```mermaid
flowchart LR
  publicButtons[Public Men and Women buttons] --> currentIds[Current lab ids]
  stagingLinks[Four staging checkout links] --> v2Ids[v2 Quest ids]
  currentIds --> liveSite[staging and main until merge]
  v2Ids --> review[Stephen reviews links and state blocks]
  review --> mergeBranch[Merge lab-panels-v2]
  mergeBranch --> publicButtons2[Public buttons sell v2]
  savedCart[Saved cart with old id] --> notice[Show panel changes]
  notice --> v2Ids
```

## What stays live until the branch is merged

`staging` and `main` are not changed by this work, so they keep today’s ids, prices, and biomarker claims. On `lab-panels-v2`, point [`labs`](lib/content/products.ts) at the four v2 ids. Public buttons all go through `cartItemFromLab` in [`lib/cart/items.ts`](lib/cart/items.ts), so on that branch they sell the v2 ids:

- [`components/CompleteLabHero.tsx`](components/CompleteLabHero.tsx) on both panel pages
- [`components/LabGenderButton.tsx`](components/LabGenderButton.tsx) on the homepage teaser and the bottom call to action
- [`components/BundledLabPanel.tsx`](components/BundledLabPanel.tsx) on testosterone cypionate and enclomiphene

Direct `/checkout?product=` links do not depend on the branch being merged. [`embeddedCheckoutSrc`](lib/cart/storefrontCheckout.ts) already forwards whatever id is in the query. Checkout is a separate app with one live branch. It does not need a matching `lab-panels-v2` branch. It loads labs from the Gen Health catalog and does not hardcode the four current panel ids. Its alias map only rewrites the four old Products-tab ids onto the current lab ids. Leave that map alone.

The four v2 ids are not in the live checkout catalog today, so those checkout links cannot be reviewed yet. They appear once the four Labs-tab records are active and storefront-eligible. That is a portal setting. This repo cannot create those records. Activating them does not change what the marketing site sells, because `staging` and `main` still send the current ids until `lab-panels-v2` is merged.

Do not add the v2 ids to `labProductAliases`. That map is what [`canonicalLabProductId`](lib/content/products.ts) applies on every checkout handoff, so aliasing the current ids to v2 would swap a cart silently.

## Behavior on lab-panels-v2

On `lab-panels-v2`, point `clientProductIds` at the four v2 ids. Prices stay $179 and $399. Keep the old lab ids in a historical set used by [`orderKindFromProductIds`](lib/affiliate/order-kind.ts), so an old lab order is still classified as a lab. Do not patch stored orders.

Saved carts live in `sessionStorage` (`lh-cart-v1`). On restore in [`components/cart/CartProvider.tsx`](components/cart/CartProvider.tsx), and again in [`app/api/cart/checkout/route.ts`](app/api/cart/checkout/route.ts) before the handoff, if a line’s id is one of the four current lab ids, replace it with the matching v2 id and return a short change note. Show that note in [`components/cart/SideCart.tsx`](components/cart/SideCart.tsx) before payment. Same rewrite on [`app/checkout/page.tsx`](app/checkout/page.tsx) when someone opens an old `?product=` link: load the v2 id and show the same note. The note is specific:

- Complete: IGF-1 and Free T3 are no longer included.
- Advanced: MMA, amylase, and lipase are no longer included. AMH is no longer included for women.

Sex-specific markers in [`components/CompleteLabBiomarkers.tsx`](components/CompleteLabBiomarkers.tsx) follow the Men / Women choice already used for the cart. Before a choice, label PSA as men and progesterone as women instead of showing both as if they were on every panel.

Copy that must drop the counts and the consultation claim on `lab-panels-v2`:

- Panel hero, biomarker headings, nav labels, homepage card, search text, and the lab FAQ schema
- [`components/CompleteLabFaq.tsx`](components/CompleteLabFaq.tsx), which currently describes an annual 100-marker panel, a 44-marker recheck, and a clinician discussion
- [`lib/content/faqs.ts`](lib/content/faqs.ts) and the Advanced description that says the panel includes a clinical review
- Product blurbs that say “64-marker” in [`lib/content/products.ts`](lib/content/products.ts) and [`components/WomenHormoneTherapy.tsx`](components/WomenHormoneTherapy.tsx)
- Phone images that have the counts in the pixels: [`public/images/complete-lab-phone.png`](public/images/complete-lab-phone.png), [`public/images/also-like-advanced.png`](public/images/also-like-advanced.png), [`public/images/products/advanced-lab.png`](public/images/products/advanced-lab.png), and the two Framer URLs stored on the lab records. Take those images off the pages. The draw and results step images do not state a count and can stay. Replacement phone art can come later, after the counts are confirmed.

New FAQ wording: one-time Quest collection, order sent ahead, results posted in the portal, no routine consultation included. Remove the annual panel and the 6-month recheck from that FAQ.

## State blocks

The portal state picker has the 50 states, Washington DC, and Puerto Rico. It does not list Guam (GU), the US Virgin Islands (VI), American Samoa (AS), or the Northern Mariana Islands (MP). Those four cannot be saved as portal exclusions. On each of the four v2 labs, set and save only the exclusions the picker offers: NY, NJ, RI, HI, and PR. Complete Lab Panel - Men v2 already shows that set in the editor. Repeat it on Complete Women v2, Advanced Men v2, and Advanced Women v2, then save each lab.

NY, NJ, RI, and HI are selectable on this site today, and nothing here blocks labs there yet. PR, GU, VI, AS, and MP are already absent from [`lib/genhealth/usStates.ts`](lib/genhealth/usStates.ts), so this site’s own checkout form cannot select them.

Add one lab-region list anyway: `NY`, `NJ`, `RI`, `HI`, `PR`, `GU`, `VI`, `AS`, `MP`. Enforce it for lab lines in [`placeCheckoutOrder`](lib/genhealth/checkout.ts) even if the Gen Health row’s `excludedStates` is empty. That is what blocks GU, VI, AS, and MP, because the portal cannot. The live payment page is the external checkout app, which has only `main`. Its public catalog response does not include `excludedStates`, and the checkout page code does not mention exclusions. Before `lab-panels-v2` is merged, open a v2 checkout link and confirm checkout itself refuses NY, NJ, RI, HI, and PR. If it does not, checkout `main` needs a change that blocks those regions for the four v2 ids only, so current lab sales stay unchanged. Intake is `products.leaderhealth.clinic`, which is not in this repo, and must refuse the same regions. GU, VI, AS, and MP are not on the checkout state list today.

## What to send Stephen before launch

Send these four links only after the v2 labs appear in checkout. The public buttons still use the current ids until `lab-panels-v2` is merged:

- https://leaderhealth.clinic/checkout?product=lab-quest-a530dda9-complete-lab-panel-men-v2
- https://leaderhealth.clinic/checkout?product=lab-quest-a530dda9-complete-lab-panel-women-v2
- https://leaderhealth.clinic/checkout?product=lab-quest-a530dda9-advanced-lab-panel-men-v2
- https://leaderhealth.clinic/checkout?product=lab-quest-a530dda9-advanced-lab-panel-women-v2

With each link, check panel name, sex, price ($179 or $399), the checkout form, and that the id is the Quest Labs-tab id rather than a Junction id or a Products-tab id. Also note, separately, that Complete does not include DHEA-S and that testosterone cypionate and enclomiphene can still be checked out without a lab.

Merge `lab-panels-v2` into `staging` only after those four links are confirmed and NY, NJ, RI, HI, and PR are saved on all four v2 labs. GU, VI, AS, and MP stay blocked in this repo because the portal cannot store them. That merge waits until you ask for it. Until then the changes exist only on `lab-panels-v2`, and `staging` and `main` keep selling today’s panels.
