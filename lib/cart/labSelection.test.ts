import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LabPage, { generateMetadata } from "@/app/labs/[slug]/page";
import { CartProvider } from "@/components/cart/CartProvider";
import { labs } from "@/lib/content/products";
import { cartItemFromLab, isSellableLine } from "./items";
import { cartRuleIssue } from "./rules";
import { resolveCartHandoff, storefrontCheckoutUrl } from "./storefrontCheckout";

const panels = [
  {
    slug: "labs-complete-panel",
    name: "Complete Panel",
    price: 179,
    count: 64,
    Men: "lab-quest-a530dda9-complete-lab-panel-men",
    Women: "lab-junction-a530dda9-complete-panel-mktg-women",
  },
  {
    slug: "labs-advance-panel",
    name: "Advanced Panel",
    price: 399,
    count: 100,
    Men: "lab-junction-a530dda9-advanced-panel-mktg-men",
    Women: "lab-junction-a530dda9-advanced-panel-mktg-women",
  },
];
const genders = ["Men", "Women"] as const;
const catalog = panels.flatMap((panel) =>
  genders.map((gender) => ({
    clientProductId: panel[gender],
    name: panel.name,
    displayName: `${panel.name} for ${gender}`,
    categoryNames: ["Labs"],
  })),
);

for (const panel of panels) {
  test(`${panel.name}: both selectors, visible FAQs and structured data agree`, async (t) => {
    // Rendering outside Next doesn't load the site's remote image configuration.
    const env = process.env;
    process.env = { ...env, NODE_ENV: "test" };
    t.after(() => { process.env = env; });
    const props = { params: Promise.resolve({ slug: panel.slug }) };
    const children = await LabPage(props);
    const html = renderToStaticMarkup(createElement(CartProvider, null, children));
    const scripts = /<script type="application\/ld\+json">(.*?)<\/script>/g;
    const schema = [...html.matchAll(scripts)].map((match) => JSON.parse(match[1]));
    const visible = html.replace(scripts, "");
    const labels = [...visible.matchAll(/aria-label="(Add [^"]+)"/g)].map((match) => match[1]);
    const expected = genders.map((gender) => `Add ${panel.name} to cart: For ${gender} · $${panel.price}`);
    assert.deepEqual(labels, [...expected, ...expected]);
    assert.ok(visible.includes(`${panel.name} · $${panel.price}`));
    assert.doesNotMatch(html, /Annual Lab Panel|6-Month Recheck|44 markers/);

    const product = schema.find((node) => node["@type"] === "Product");
    assert.equal(product.name, panel.name);
    assert.equal(product.offers.price, String(panel.price));
    assert.ok(product.description.includes(`${panel.count} biomarkers`));
    assert.deepEqual(await generateMetadata(props), { title: panel.name, description: product.description });
    const questions = schema.find((node) => node["@type"] === "FAQPage").mainEntity;
    assert.equal(questions[0].acceptedAnswer.text, product.description);
    for (const question of questions) {
      for (const text of [question.name, question.acceptedAnswer.text]) {
        assert.ok(visible.includes(renderToStaticMarkup(text)), text);
      }
    }
  });

  for (const gender of genders) {
    test(`${panel.name} for ${gender} hands off one correctly priced lab variant`, () => {
      const lab = labs.find((entry) => entry.slug === panel.slug)!;
      const item = cartItemFromLab(lab, gender);
      assert.equal(item.name, panel.name);
      assert.equal(item.variant, `For ${gender}`);
      assert.equal(item.clientProductId, panel[gender]);
      assert.equal(item.priceLabel, `$${panel.price}`);
      assert.equal(item.amount, panel.price);
      assert.equal(item.quantity, 1);
      assert.ok(isSellableLine(item));
      assert.equal(cartRuleIssue([item]), null);
      const result = resolveCartHandoff([item], catalog);
      assert.ok(result.ok);
      assert.equal(storefrontCheckoutUrl(result.ids), `/checkout?product=${panel[gender]}`);
    });
  }
}

test("a second panel or a different sex selection requires removing the first lab", () => {
  const lines = labs.flatMap((lab) => genders.map((gender) => cartItemFromLab(lab, gender)));
  for (const first of lines) {
    for (const second of lines) {
      if (first.id === second.id) continue;
      const issue = cartRuleIssue([first, second]);
      assert.match(issue ?? "", /already has a lab panel.*Remove it/i);
    }
  }
});
