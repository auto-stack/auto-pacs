import { deepEqual, equal, throws } from "node:assert/strict";
import { createPrivateKey } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { signIndex, verifyIndex } from "../scripts/index-signature.mjs";

const fixture = (name) => new URL(`fixtures/v1/${name}`, import.meta.url);
const payload = readFileSync(fixture("payload.json"));
const snapshot = JSON.parse(readFileSync(fixture("snapshot.json"), "utf8"));
const publicKey = readFileSync(fixture("test-public-key.pem"));
const trustedKeys = new Map([["fixture-v1", publicKey]]);

// Public RFC 8032 test-vector seed, used only in this offline fixture.
const seed = "9d61b19deffd5a60ba844af492ec2cc4" + "4449c5697b326919703bac031cae7f60";
const testKey = createPrivateKey({
  key: Buffer.from("302e020100300506032b657004220420" + seed, "hex"),
  format: "der",
  type: "pkcs8",
}).export({ format: "pem", type: "pkcs8" });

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
