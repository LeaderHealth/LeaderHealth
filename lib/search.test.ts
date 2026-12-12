import assert from "node:assert/strict";
import { test } from "node:test";
import { searchSite, searchSuggestions } from "./search";

for (const [hyphenated, spaced] of [
  ["GLP-1", "GLP 1"],
  ["weight-loss", "weight loss"],
]) {
  test(`${hyphenated} matches ${spaced} in ranked results, previews and suggestions`, () => {
    const results = searchSite(hyphenated);
    assert.ok(results.treatments.length > 0);
    if (hyphenated === "GLP-1") assert.ok(results.faq.length > 0);
    assert.deepEqual(results, searchSite(spaced));
    assert.deepEqual(searchSuggestions(hyphenated), searchSuggestions(spaced));
  });
}

test("only blank searches browse the catalog", () => {
  assert.ok(searchSite("   ").treatments.length > 0);
  assert.deepEqual(searchSuggestions("   "), []);
  assert.deepEqual(searchSite("---"), { treatments: [], articles: [], faq: [], labs: [] });
  assert.deepEqual(searchSuggestions("---"), []);
});

test("a plus sign remains part of a treatment name", () => {
  assert.ok(searchSite("NAD+").treatments.some((hit) => hit.id === "longevity-nad"));
  assert.deepEqual(searchSite("NAD++").treatments, []);
});
