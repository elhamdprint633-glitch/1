export async function hashPin(pin: string, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<string> {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN يجب أن يكون من 4 إلى 8 أرقام');
  const saltHex = Array.from(salt).map(byte => byte.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${saltHex}:${pin}`));
  const hash = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${saltHex}:${hash}`;
}
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  const [salt] = stored.split(':');
  if (!salt) return false;
  const candidate = await hashPin(pin, new Uint8Array((salt.match(/.{2}/g) ?? []).map(byte => parseInt(byte, 16))));
  return candidate === stored;
}
