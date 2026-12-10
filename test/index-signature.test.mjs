import { deepEqual, equal, throws } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { signIndex, verifyIndex } from "../scripts/index-signature.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";

const fixture = (name) => new URL(`fixtures/v1/${name}`, import.meta.url);
const payload = readFileSync(fixture("payload.json"));
const snapshot = JSON.parse(readFileSync(fixture("snapshot.json"), "utf8"));
const trustedKeys = new Map([["fixture-v1", testPublicKey]]);

test("signing reproduces the golden envelope and verifies the exact payload bytes", () => {
  deepEqual(signIndex(payload, "fixture-v1", testKey), snapshot);
  const verified = verifyIndex(snapshot, trustedKeys);
  deepEqual(verified, payload);
  equal(JSON.parse(verified.toString("utf8")).artifacts[0].summary, "互操作样本");
});

test("payload changes, unknown keys, and noncanonical encodings are rejected", () => {
  const changed = { ...snapshot, payload_b64: Buffer.concat([payload, Buffer.from(" ")]).toString("base64") };
  throws(() => verifyIndex(changed, trustedKeys), /invalid index signature/u);
  throws(() => verifyIndex({ ...snapshot, key_id: "other" }, trustedKeys), /untrusted key_id/u);
  throws(() => verifyIndex({ ...snapshot, signature_b64: snapshot.signature_b64 + "\n" }, trustedKeys), /invalid base64/u);
  throws(() => verifyIndex({ ...snapshot, schema: "auto-pacs-index-envelope/2" }, trustedKeys), /unknown envelope schema/u);
});
