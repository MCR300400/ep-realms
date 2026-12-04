/**
 * Formatta numeri grandi nello stile RPG incrementale:
 * 1..999, 1k, 1M, 1a, 1b, ..., 1z, 1aa, 1ab, ..., 1zz
 */
export function suffixForTier(tier: number): string {
  if (tier <= 0) return '';
  if (tier === 1) return 'k';
  if (tier === 2) return 'M';

  const n = tier - 3;
  if (n < 26) {
    return String.fromCharCode(97 + n); // a..z
  }
  const m = n - 26;
  if (m < 26 * 26) {
    const first = Math.floor(m / 26);
    const second = m % 26;
    return String.fromCharCode(97 + first) + String.fromCharCode(97 + second); // aa..zz
  }
  return `e${tier * 3}`;
}

export function formatNum(value: number, allowSmallDecimals = false): string {
  if (!Number.isFinite(value)) return '∞';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs < 1000) {
    if (allowSmallDecimals && abs % 1 !== 0) {
      return `${sign}${Number(abs.toFixed(1))}`;
    }
    return `${sign}${Math.round(abs)}`;
  }

  let tier = Math.floor(Math.log10(abs) / 3);
  let scaled = abs / Math.pow(10, tier * 3);

  // Determina precisione leggibile (2 decimali < 10, 1 decimale < 100, 0 decimali >= 100)
  const decimals = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  let rounded = Number(scaled.toFixed(decimals));

  // Gestisce il caso limite tipo 999.95k -> 1M
  if (rounded >= 1000) {
    tier += 1;
    scaled = abs / Math.pow(10, tier * 3);
    const d2 = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
    rounded = Number(scaled.toFixed(d2));
  }

  // Rimuove eventuali zeri superflui (es. 1.00k -> 1k, 1.50M -> 1.5M)
  const clean = String(rounded);
  return `${sign}${clean}${suffixForTier(tier)}`;
}
