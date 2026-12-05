/**
 * Integer-paise monetary helpers (1 INR = 100 paise).
 * Floating-point numbers are never used for currency calculations.
 */
export function formatInrFromPaise(paise: number): string {
  const safePaise = Number.isInteger(paise) ? paise : Math.round(paise);
  const sign = safePaise < 0 ? '-' : '';
  const abs = Math.abs(safePaise);
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;

  const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  if (remPaise === 0) {
    return `${sign}₹${formattedRupees}`;
  }

  return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
}
