/** AES-256-GCM for the Fate record. Needs a secure context (HTTPS or localhost). Pure. */
export const available = () => !!globalThis.crypto?.subtle;

const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const newKey = () => toB64(crypto.getRandomValues(new Uint8Array(32)));

const importKey = (key) => crypto.subtle.importKey("raw", fromB64(key), "AES-GCM", false, ["encrypt", "decrypt"]);

export async function seal(value, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await importKey(key),
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return { v: 1, iv: toB64(iv), data: toB64(data) };
}

/** Throws when the key does not fit or the record was altered. */
export async function open(blob, key) {
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(blob.iv) },
    await importKey(key),
    fromB64(blob.data),
  );
  return JSON.parse(new TextDecoder().decode(data));
}
