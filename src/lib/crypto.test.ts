import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { decrypt, encrypt } from "./crypto";

beforeAll(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

describe("crypto", () => {
  it("round-trips a value with a random IV", () => {
    const a = encrypt("access-sandbox-123");
    expect(a).not.toBe(encrypt("access-sandbox-123"));
    expect(decrypt(a)).toBe("access-sandbox-123");
  });

  it("rejects tampered ciphertext", () => {
    const [iv, tag, data] = encrypt("secret").split(".");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    expect(() => decrypt([iv, tag, flipped.toString("base64")].join("."))).toThrow();
  });
});
