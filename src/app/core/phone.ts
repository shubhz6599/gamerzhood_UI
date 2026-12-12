/** Same rule as the backend: returns +91XXXXXXXXXX or null. */
export function normalizeIndianPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-()]/g, '');
  const m = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(cleaned);
  return m ? `+91${m[1]}` : null;
}

export function maskPhone(phone: string): string {
  return phone.length >= 10 ? `${phone.slice(0, 5)}XXXXX${phone.slice(-2)}` : phone;
}
