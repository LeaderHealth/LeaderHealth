import assert from "node:assert/strict";
import { test } from "node:test";
import { agreementContractChanged, agreementLockReason, signedAgreementChange, type AgreementEditTerms } from "./agreement-edit";

const signed: AgreementEditTerms = {
  title: "test",
  effectiveOn: "2026-12-01",
  expiresOn: "2027-01-31",
  monthlyCents: 1000,
  campaignPayCents: null,
  platforms: ["Instagram", "TikTok"],
  posts: [
    { platform: "Instagram", type: "Reel", count: 1 },
    { platform: "TikTok", type: "Video", count: 1 },
  ],
  guidelines: "dwfc",
};

test("an active agreement can change its name and a higher monthly amount", () => {
  assert.match(agreementLockReason("signed", "dates"), /new version/);
  assert.equal(agreementLockReason("draft", "dates"), "");
  assert.equal(signedAgreementChange(signed, { ...signed, title: "Winter test", monthlyCents: 1500 }, false), "");
  assert.equal(signedAgreementChange(signed, { ...signed, monthlyCents: 500 }, false), "amend");
  assert.equal(signedAgreementChange(signed, { ...signed, effectiveOn: "2026-11-01" }, false), "amend");
  assert.equal(signedAgreementChange(signed, signed, true), "amend");
});

test("a waiting agreement treats every change except the name as a new review", () => {
  assert.equal(agreementContractChanged(signed, { ...signed, title: "Renamed" }, false), false);
  assert.equal(agreementContractChanged(signed, { ...signed, guidelines: "Updated" }, false), true);
  assert.equal(agreementContractChanged(signed, signed, false), false);
});
