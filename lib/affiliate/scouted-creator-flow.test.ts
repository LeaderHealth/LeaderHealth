import assert from "node:assert/strict";
import test from "node:test";
import type { DarkUgcCreator } from "./darkugc";
import { bannedBriefWord, briefReady, fitChecks, generateBrief, inferBriefLang, nextStepCopy, outreachMessage, outreachPayload } from "./scouted-creator-flow";

const creator = (patch: Partial<DarkUgcCreator> = {}): DarkUgcCreator => ({
  name: "karla.musa",
  profileUrl: "https://www.tiktok.com/@karla.musa",
  brands: ["Musa"],
  platform: "TikTok",
  country: "MX",
  followers: "9.4K",
  darkugcUrl: "https://darkugc.com/creator/karla.musa",
  libraryVideos: "54",
  libraryViews: "45M",
  typicalViews: "438K",
  videosOver100k: "54",
  lastPost: "2026-09-22",
  matchingVideos: "54",
  matchingViews: "45M",
  avatarUrl: "",
  topVideos: [{ url: "https://darkugc.com/video/tt-1", thumbUrl: "", views: "7.8M", posted: "2026-07-18", format: "Problem → app answer", openingLine: "diosito tengo cólicos pero NO me baja", engagement: "6.4%" }],
  ...patch,
});

test("spanish opening lines default the brief to spanish", () => {
  assert.equal(inferBriefLang(creator()), "es");
  assert.equal(inferBriefLang(creator({ topVideos: [{ url: "https://darkugc.com/video/tt-2", thumbUrl: "", views: "1M", posted: "2026-12-01", format: "Talking head", openingLine: "Tired all the time", engagement: "4%" }] })), "en");
});

test("brief generation stays on the chosen category and can keep going", () => {
  const first = generateBrief({ category: "tired", lang: "en", answer: "labs", seed: 0 });
  const second = generateBrief({ category: "tired", lang: "en", answer: "labs", seed: 1 });
  const later = generateBrief({ category: "tired", lang: "en", answer: "labs", seed: 10_000 });
  const cycle = generateBrief({ category: "cycle", lang: "en", answer: "panel", seed: 1 });
  const spanish = generateBrief({ category: "horm", lang: "es", answer: "visit", seed: 3 });
  assert.equal(first.problem, "Tired all the time and no one knows why?");
  assert.notEqual(second.problem + second.relate, first.problem + first.relate);
  assert.equal(briefReady(second.problem, second.relate, second.answer), true);
  assert.equal(briefReady(later.problem, later.relate, later.answer), true);
  assert.equal(briefReady(cycle.problem, cycle.relate, cycle.answer), true);
  assert.equal(briefReady(spanish.problem, spanish.relate, spanish.answer), true);
  assert.match(cycle.problem + cycle.relate, /cycle|period|calendar|cramp/i);
  assert.match(spanish.answer, /Leader Health|app|clínico/);
  const seen = new Set<string>();
  for (let seed = 0; seed < 80; seed += 1) {
    const brief = generateBrief({ category: "labs", lang: "en", answer: "labs", seed });
    assert.equal(bannedBriefWord(brief.problem, brief.relate, brief.answer), "");
    seen.add(`${brief.problem}|${brief.relate}|${brief.answer}`);
  }
  assert.ok(seen.size >= 40);
});

test("a brief cannot promise a result", () => {
  assert.equal(bannedBriefWord("Tired all the time", "Act it out", "This will cure it"), "cure");
  assert.equal(briefReady("Tired all the time", "Act it out", "Order labs in the Leader Health app"), true);
  assert.equal(briefReady("Tired all the time", "Act it out", "This will cure it"), false);
});

test("fit checks use the creator country and last post", () => {
  const checks = fitChecks(creator(), new Date("2026-12-23T00:00:00Z"));
  assert.equal(checks.find((check) => check.key === "loc")?.ok, false);
  assert.equal(checks.find((check) => check.key === "active")?.ok, false);
  assert.equal(checks.find((check) => check.key === "lang")?.ok, true);
  assert.equal(fitChecks(creator({ country: "US", lastPost: "2026-12-20" }), new Date("2026-12-23T00:00:00Z")).find((check) => check.key === "loc")?.ok, true);
});

test("the next step follows the mockup order", () => {
  assert.equal(nextStepCopy({ refs: 0, briefSaved: false, fitReviewed: false, openFit: 2, copied: false }).step, "videos");
  assert.equal(nextStepCopy({ refs: 1, briefSaved: false, fitReviewed: false, openFit: 2, copied: false }).step, "brief");
  assert.equal(nextStepCopy({ refs: 1, briefSaved: true, fitReviewed: false, openFit: 0, copied: false }).step, "fit");
  assert.equal(nextStepCopy({ refs: 1, briefSaved: true, fitReviewed: true, openFit: 2, copied: false }).step, "fit");
  assert.equal(nextStepCopy({ refs: 1, briefSaved: true, fitReviewed: true, openFit: 0, copied: false }).step, "reach");
  assert.match(outreachMessage({ name: "karla.musa", lang: "en", len: "30", problem: "Tired all the time" }), /karla\.musa/);
  assert.match(outreachPayload({ message: "Hi", attachBrief: false, attachApp: true, script: "", applicationUrl: "https://leaderhealth.clinic/affiliates/apply?link=abc" }), /affiliates\/apply\?link=abc/);
});
