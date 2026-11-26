import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const PREFIX = "tl1"; // versioned payload: tl1:iv:tag:ciphertext (all base64)

function masterKeyMaterial(): Buffer {
  const raw = process.env.TOKENLEDGER_MASTER_KEY;
  if (!raw || raw.length < 16) {
    throw new Error(
      "TOKENLEDGER_MASTER_KEY must be set to a string of at least 16 characters",
    );
  }
  return scryptSync(raw, "tokenledger-v1", 32);
}

/** Encrypt a provider API key for at-rest storage. */
export function encryptSecret(plain: string): string {
  const key = masterKeyMaterial();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64"), tag.toString("base64"), enc.toString("base64")].join(
    ":",
  );
}

/** Decrypt a stored provider API key. */
export function decryptSecret(payload: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(":");
  if (version !== PREFIX || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted secret format");
  }
  const key = masterKeyMaterial();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
