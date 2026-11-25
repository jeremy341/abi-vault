import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function createConsentState() {
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  return { value: `${state}.${nonce}`, nonce };
}

export function hashConsentValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function matchesHash(value: string, storedHash: string | null | undefined) {
  if (!storedHash || !/^[0-9a-f]{64}$/i.test(storedHash)) return false;
  return timingSafeEqual(
    Buffer.from(hashConsentValue(value), "hex"),
    Buffer.from(storedHash, "hex"),
  );
}

export function isValidConsentState(
  value: string,
  storedStateHash: string | null | undefined,
  storedNonceHash: string | null | undefined,
) {
  const parts = /^([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!parts) return false;
  return matchesHash(value, storedStateHash) && matchesHash(parts[2], storedNonceHash);
}
