// Encrypts a document (like the roster PDF) with the same key as links.enc.json, so only
// phones that have unlocked the shortcuts can open it. Output: 12-byte IV followed by the AES-GCM data.
// Usage: SHORTCUTS_PASSWORD=... node tools/encrypt-doc.mjs path/to/file.pdf docs/name.bin
// If the password (or salt) of links.enc.json changes, re-encrypt every file in docs/.
import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";

const unb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
const password = process.env.SHORTCUTS_PASSWORD;
const [src, out] = process.argv.slice(2);
if (!password || !src || !out) {
  console.error("Usage: SHORTCUTS_PASSWORD=... node tools/encrypt-doc.mjs file.pdf docs/name.bin");
  process.exit(1);
}

const links = JSON.parse(readFileSync(new URL("../links.enc.json", import.meta.url), "utf8"));
const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
const key = await crypto.subtle.deriveKey(
  { name: "PBKDF2", hash: "SHA-256", salt: unb64(links.salt), iterations: links.iterations },
  base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
);
try {
  await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(links.iv) }, key, unb64(links.data));
} catch {
  console.error("That password doesn't open links.enc.json. Encrypt links.json first.");
  process.exit(1);
}
const iv = crypto.getRandomValues(new Uint8Array(12));
const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, readFileSync(src)));
writeFileSync(out, Buffer.concat([iv, data]));
console.log("Wrote " + out);
