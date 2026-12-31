// Code affiché dans le QR code pendant une minute. Même calcul que screenCode dans Fidelite.gs.
export async function screenCode(key, minute) {
  const encoder = new TextEncoder();
  const secret = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", secret, encoder.encode(String(minute))));
  return Array.from(signature.slice(0, 6), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const cleanKey = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
