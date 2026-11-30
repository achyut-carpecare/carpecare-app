import {
  randomBytes,
  randomInt,
  createHash,
  timingSafeEqual,
  scryptSync,
} from "crypto";

export function generateToken(length = 32): string {
  return randomBytes(length).toString("hex");
}

export function generateOtp(length = 6): string {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return randomInt(min, max + 1).toString();
}

export function generateBackupCode(): string {
  const raw = randomBytes(5).toString("hex").toUpperCase();
  return `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function compareTokenHash(token: string, hash: string): boolean {
  const generatedHash = hashToken(token);
  try {
    return timingSafeEqual(
      Buffer.from(generatedHash, "hex"),
      Buffer.from(hash, "hex"),
    );
  } catch {
    return false;
  }
}

const OTP_SCRYPT_KEYLEN = 32;

/**
 * Hashes a short, low-entropy secret (a 6-digit OTP) - unlike hashToken,
 * which is only safe for high-entropy random tokens. A 6-digit code has
 * ~900k possible values, trivially precomputable into a rainbow table
 * against a single fast unsalted hash. scrypt is deliberately slow and
 * memory-hard, and the salt is unique per call, so neither a precomputed
 * table nor a fast brute force of this one value is cheap.
 */
export function hashOtp(otp: string): string {
  const salt = randomBytes(16);
  const derivedKey = scryptSync(otp, salt, OTP_SCRYPT_KEYLEN);
  return `${salt.toString("hex")}:${derivedKey.toString("hex")}`;
}

export function compareOtpHash(otp: string, stored: string): boolean {
  const [saltHex, keyHex] = stored.split(":");
  if (!saltHex || !keyHex) return false;

  try {
    const salt = Buffer.from(saltHex, "hex");
    const expectedKey = Buffer.from(keyHex, "hex");
    const derivedKey = scryptSync(otp, salt, OTP_SCRYPT_KEYLEN);
    return timingSafeEqual(derivedKey, expectedKey);
  } catch {
    return false;
  }
}
