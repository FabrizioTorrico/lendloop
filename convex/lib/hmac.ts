// Pure Web Crypto HMAC-SHA256 signing & verification.
// Default Convex V8 runtime compatible — do NOT add "use node" or import node:crypto.

export const MIN_SECRET_LENGTH = 32;
export const DEFAULT_MAX_SKEW_SEC = 300;
const SIGNATURE_REGEX = /^v1=([0-9a-f]{64})$/;

const encoder = new TextEncoder();

export function buildCanonicalPayload(
  timestampSec: string,
  method: string,
  pathnameWithSearch: string,
  rawBody: string = ""
): string {
  return `${timestampSec}.${method.toUpperCase()}.${pathnameWithSearch}.${rawBody}`;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export async function signHmacSha256(
  secret: string,
  payload: string
): Promise<string> {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `HMAC secret must be at least ${MIN_SECRET_LENGTH} characters long.`
    );
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `v1=${bytesToHex(new Uint8Array(mac))}`;
}

export interface VerifySignedRequestParams {
  secret: string | undefined;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  method: string;
  pathnameWithSearch: string;
  rawBody?: string;
  nowSec?: number;
  maxSkewSec?: number;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; status: 401 | 500; reason: string };

export async function verifySignedRequest(
  params: VerifySignedRequestParams
): Promise<VerifyResult> {
  const {
    secret,
    signatureHeader,
    timestampHeader,
    method,
    pathnameWithSearch,
    rawBody = "",
    nowSec = Math.floor(Date.now() / 1000),
    maxSkewSec = DEFAULT_MAX_SKEW_SEC,
  } = params;

  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return { ok: false, status: 500, reason: "SERVER_SECRET_MISCONFIGURED" };
  }

  if (!timestampHeader || !/^\d{10,13}$/.test(timestampHeader.trim())) {
    return { ok: false, status: 401, reason: "MISSING_OR_INVALID_TIMESTAMP" };
  }

  const parsedTs = Number(timestampHeader.trim());
  if (!Number.isSafeInteger(parsedTs)) {
    return { ok: false, status: 401, reason: "INVALID_TIMESTAMP" };
  }

  if (Math.abs(nowSec - parsedTs) > maxSkewSec) {
    return { ok: false, status: 401, reason: "TIMESTAMP_OUT_OF_WINDOW" };
  }

  if (!signatureHeader || !SIGNATURE_REGEX.test(signatureHeader.trim())) {
    return { ok: false, status: 401, reason: "MALFORMED_SIGNATURE" };
  }

  const canonical = buildCanonicalPayload(
    timestampHeader.trim(),
    method,
    pathnameWithSearch,
    rawBody
  );
  const expected = await signHmacSha256(secret, canonical);

  if (!constantTimeEqual(signatureHeader.trim(), expected)) {
    return { ok: false, status: 401, reason: "SIGNATURE_MISMATCH" };
  }

  return { ok: true };
}
