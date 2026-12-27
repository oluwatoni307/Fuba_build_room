import assert from "node:assert/strict";
import { test } from "node:test";
import { lateSubmission, validateWebLink } from "../rules/late-work.ts";

const beforeDue = new Date("2027-01-10T10:00:00+01:00");
const dueOn = new Date("2027-01-10T23:59:00+01:00");
const afterDue = new Date("2027-01-11T00:05:00+01:00");

test("open sprint before deadline allows on-time editing under every late rule", () => {
  for (const lateRule of ["locked", "accepted_with_penalty", "open_until_closed"] as const) {
    const res = lateSubmission({ now: beforeDue, dueOn, lateRule, latePenalty: 5, stage: "open", reopened: false });
    assert.deepEqual({ canEdit: res.canEdit, willBeLate: res.willBeLate, penaltyPoints: res.penaltyPoints }, { canEdit: true, willBeLate: false, penaltyPoints: 0 });
  }
});

test("after deadline each late rule matches database access rules", () => {
  assert.equal(lateSubmission({ now: afterDue, dueOn, lateRule: "locked", latePenalty: 5, stage: "open", reopened: false }).canEdit, false);
  const penalized = lateSubmission({ now: afterDue, dueOn, lateRule: "accepted_with_penalty", latePenalty: 5, stage: "open", reopened: false });
  assert.equal(penalized.canEdit, true);
  assert.equal(penalized.willBeLate, true);
  assert.equal(penalized.penaltyPoints, 5);
  const open = lateSubmission({ now: afterDue, dueOn, lateRule: "open_until_closed", latePenalty: 5, stage: "open", reopened: false });
  assert.equal(open.canEdit, true);
  assert.equal(open.willBeLate, true);
  assert.equal(open.penaltyPoints, 0);
});

test("reopened submission stays editable during marking and closed after publish", () => {
  assert.equal(lateSubmission({ now: afterDue, dueOn, lateRule: "locked", latePenalty: 5, stage: "marking", reopened: true }).canEdit, true);
  assert.equal(lateSubmission({ now: afterDue, dueOn, lateRule: "locked", latePenalty: 5, stage: "marking", reopened: false }).canEdit, false);
  assert.equal(lateSubmission({ now: afterDue, dueOn, lateRule: "locked", latePenalty: 5, stage: "published", reopened: true }).canEdit, false);
});

test("validateWebLink accepts only http(s) URLs up to 2000 chars", () => {
  assert.equal(validateWebLink(""), null);
  assert.equal(validateWebLink("https://youtu.be/abc123"), null);
  assert.equal(validateWebLink("http://example.com/demo"), null);
  assert.match(validateWebLink("javascript:alert(1)") ?? "", /http:\/\//);
  assert.match(validateWebLink("www.youtube.com/watch?v=1") ?? "", /http:\/\//);
  assert.match(validateWebLink("https://example.com/" + "a".repeat(2000)) ?? "", /too long/);
});
