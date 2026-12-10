import { createPrivateKey } from "node:crypto";
import { readFileSync } from "node:fs";

// Public RFC 8032 test-vector seed, used only in offline cases.
const seed = "9d61b19deffd5a60ba844af492ec2cc4" + "4449c5697b326919703bac031cae7f60";
export const testKey = createPrivateKey({
  key: Buffer.from("302e020100300506032b657004220420" + seed, "hex"),
  format: "der",
  type: "pkcs8",
}).export({ format: "pem", type: "pkcs8" });
export const testPublicKey = readFileSync(new URL("../fixtures/v1/test-public-key.pem", import.meta.url));
