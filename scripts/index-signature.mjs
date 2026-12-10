import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";

const schema = "auto-pacs-index-envelope/1";
const keyIdPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/u;

function decodeBase64(text) {
  if (typeof text !== "string") throw new Error("invalid base64");
  const bytes = Buffer.from(text, "base64");
  if (bytes.toString("base64") !== text) throw new Error("invalid base64");
  return bytes;
}

export function signIndex(payload, keyId, privateKeyPem) {
  if (!Buffer.isBuffer(payload) || payload.length === 0) {
    throw new Error("expected nonempty index bytes");
  }
  if (typeof keyId !== "string" || !keyIdPattern.test(keyId)) {
    throw new Error("invalid key_id");
  }
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("expected Ed25519 key");

  return {
    schema,
    key_id: keyId,
    payload_b64: payload.toString("base64"),
    signature_b64: sign(null, payload, key).toString("base64"),
  };
}

export function verifyIndex(envelope, trustedKeys) {
  if (envelope?.schema !== schema) throw new Error("unknown envelope schema");
  const keyId = envelope.key_id;
  if (typeof keyId !== "string" || !keyIdPattern.test(keyId) || !trustedKeys.has(keyId)) {
    throw new Error("untrusted key_id");
  }
  const key = createPublicKey(trustedKeys.get(keyId));
  if (key.asymmetricKeyType !== "ed25519") throw new Error("expected Ed25519 key");

  const payload = decodeBase64(envelope.payload_b64);
  const signature = decodeBase64(envelope.signature_b64);
  if (payload.length === 0) throw new Error("empty index payload");
  if (signature.length !== 64 || !verify(null, payload, key, signature)) {
    throw new Error("invalid index signature");
  }
  return payload;
}
