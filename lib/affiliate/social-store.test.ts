import assert from "node:assert/strict";
import { test } from "node:test";
import { retainedFacebookPages, retainedFacebookProfile } from "./social-store";

test("a profile save keeps pages and a page save keeps the profile token", () => {
  const pages = retainedFacebookPages({
    pages: [{ accountId: "111", accountName: "Page", accessToken: "page-token", instagramAccountId: null, instagramAccountName: null }],
  });
  assert.equal(pages.length, 1);
  assert.equal(pages[0]?.accountId, "111");
  assert.equal(pages[0]?.accessToken, "page-token");
  const profile = retainedFacebookProfile({
    profileAccountId: "99",
    profileAccountName: "Leader Angie",
    profileAccessToken: "profile-token",
  });
  assert.equal(profile.profileAccountId, "99");
  assert.equal(profile.profileAccountName, "Leader Angie");
  assert.equal(profile.profileAccessToken, "profile-token");
  assert.equal(retainedFacebookProfile({ pages }).profileAccessToken, null);
  assert.deepEqual(retainedFacebookPages({ profileAccessToken: "profile-token" }), []);
});
