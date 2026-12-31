import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("settings and ads start routes no longer offer a new ads connection", () => {
  const connect = readFileSync(new URL("../../app/affiliates/(dashboard)/connect/page.tsx", import.meta.url), "utf8");
  const metaStart = readFileSync(new URL("../../app/api/affiliate/social/meta-ads/start/route.ts", import.meta.url), "utf8");
  const tiktokStart = readFileSync(new URL("../../app/api/affiliate/social/tiktok-ads/start/route.ts", import.meta.url), "utf8");
  const googleStart = readFileSync(new URL("../../app/api/affiliate/social/google-ads/start/route.ts", import.meta.url), "utf8");
  const metaCallback = readFileSync(new URL("../../app/api/affiliate/social/meta-ads/callback/route.ts", import.meta.url), "utf8");
  const tiktokCallback = readFileSync(new URL("../../app/api/affiliate/social/tiktok-ads/callback/route.ts", import.meta.url), "utf8");
  const googleCallback = readFileSync(new URL("../../app/api/affiliate/social/google-ads/callback/route.ts", import.meta.url), "utf8");
  const postReview = readFileSync(new URL("./post-review.ts", import.meta.url), "utf8");
  assert.equal(/Connect ads|Change ads|meta-ads\/start|tiktok-ads\/start|google-ads\/start/.test(connect), false);
  assert.match(connect, /Disconnect ads account/);
  assert.match(connect, /\/api\/affiliate\/social\/tiktok\/start/);
  assert.match(connect, /\/api\/affiliate\/social\/instagram\/start/);
  assert.match(connect, /\/api\/affiliate\/social\/meta\/start/);
  assert.match(connect, /\/api\/affiliate\/social\/youtube\/start/);
  assert.match(connect, /\/api\/affiliate\/social\/snapchat\/start/);
  for (const source of [metaStart, tiktokStart, googleStart, metaCallback, tiktokCallback, googleCallback]) {
    assert.match(source, /\/affiliates\/connect/);
    assert.equal(/saveAdsConnection|tiktokAdsAuthorizeUrl|googleAdsAuthorizeUrl|metaAdsAuthorizeUrl/.test(source), false);
  }
  assert.equal(/writePaidViews|refreshPaidViews/.test(postReview), false);
  assert.match(postReview, /paidViews: counts\.paidViews/);
});
