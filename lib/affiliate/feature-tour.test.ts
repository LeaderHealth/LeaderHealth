import assert from "node:assert/strict";
import { test } from "node:test";
import { dashboardTourSteps, featureTourPending } from "./feature-tour";

test("only a pending tour is unfinished", () => {
  assert.equal(featureTourPending("pending"), true);
  assert.equal(featureTourPending("done"), false);
  assert.equal(featureTourPending(undefined), false);
  assert.equal(featureTourPending(null), false);
});

test("an affiliate tour opens every content, stats, and payout subsection", () => {
  const steps = dashboardTourSteps("affiliate");
  const hrefs = steps.map((step) => step.href);
  assert.ok(hrefs.includes("/affiliates/posts"));
  assert.ok(hrefs.includes("/affiliates/posts/new"));
  assert.ok(hrefs.includes("/affiliates/campaigns"));
  assert.ok(hrefs.includes("/affiliates/contracts"));
  for (const section of ["social", "web", "posts", "labs"]) {
    assert.ok(steps.some((step) => step.href === "/affiliates/stats" && step.section === section));
  }
  for (const section of ["earnings", "history"]) {
    assert.ok(steps.some((step) => step.href === "/affiliates/payouts" && step.section === section));
  }
  const earnings = steps.find((step) => step.key === "payouts-earnings");
  assert.match(earnings?.body ?? "", /agreement, campaign, social, website, and advertising rights/);
  const orders = steps.find((step) => step.key === "stats-orders");
  const social = steps.find((step) => step.key === "stats-social");
  assert.match(orders?.body ?? "", /tracking link and promo code/);
  assert.match(social?.body ?? "", /Instagram, Facebook, TikTok, YouTube, and Snapchat/);
  assert.equal(/paid views/i.test(social?.body ?? ""), false);
  const settings = steps.find((step) => step.key === "settings");
  assert.equal(/ads account/i.test(`${settings?.body ?? ""} ${settings?.points.join(" ") ?? ""}`), false);
  assert.equal(/commission/i.test(orders?.body ?? ""), false);
});

test("a sub admin omits admin-only routes and leaves that work with an Admin", () => {
  const admin = dashboardTourSteps("admin");
  const sub = dashboardTourSteps("sub");
  const blocked = ["/admin/affiliates/add-an-affiliate", "/admin/affiliates/applications", "/admin/affiliates/team", "/admin/affiliates/settings/payments"];
  for (const href of blocked) {
    assert.equal(sub.some((step) => step.href === href), false);
    assert.equal(admin.some((step) => step.href === href), true);
  }
  assert.match(sub.find((step) => step.key === "accounts")?.body ?? "", /Applications stay with an Admin/);
  assert.match(sub.find((step) => step.key === "payouts")?.body ?? "", /Approving and recording a payment stays with an Admin/);
  assert.match(sub.find((step) => step.key === "records")?.body ?? "", /Team and payment rates stay with an Admin/);
  assert.match(admin.find((step) => step.key === "payouts")?.points.join(" ") ?? "", /agreement, campaign, social, website, and advertising rights/);
  assert.match(admin.find((step) => step.key === "payouts")?.points.join(" ") ?? "", /Trybe amounts stay off Payouts/);
  assert.match(admin.find((step) => step.key === "pending-posts")?.points.join(" ") ?? "", /Leave the note empty and the button says Approve/);
  assert.match(admin.find((step) => step.key === "published")?.points.join(" ") ?? "", /Request advertising rights once the post is verified/);
  assert.match(dashboardTourSteps("affiliate").find((step) => step.key === "my-posts")?.points.join(" ") ?? "", /Accept locks the fee and the days/);
  assert.equal(/lab\s+commission/i.test(admin.find((step) => step.key === "payouts")?.body ?? ""), false);
});

test("a full-access admin tour includes Research and a sub admin omits it", () => {
  const admin = dashboardTourSteps("admin");
  const sub = dashboardTourSteps("sub");
  const research = [
    "/admin/affiliates/research/scouting",
    "/admin/affiliates/research/library",
    "/admin/affiliates/research/scoreboard",
  ];
  for (const href of research) {
    assert.equal(admin.some((step) => step.href === href), true);
    assert.equal(sub.some((step) => step.href === href), false);
  }
  assert.match(admin.find((step) => step.key === "research-library")?.body ?? "", /Approval stays in Trybe/);
  assert.match(admin.find((step) => step.key === "research-library")?.points.join(" ") ?? "", /Creators connect Instagram for partnership ads/);
  assert.match(admin.find((step) => step.key === "research-library")?.points.join(" ") ?? "", /do not connect an ads account/);
  assert.match(admin.find((step) => step.key === "research-scoreboard")?.body ?? "", /Trybe earnings/);
  assert.match(admin.find((step) => step.key === "research-scoreboard")?.body ?? "", /stay off Payouts/);
  assert.equal(dashboardTourSteps("affiliate").some((step) => /trybe/i.test(`${step.title} ${step.body} ${step.points.join(" ")}`)), false);
});
