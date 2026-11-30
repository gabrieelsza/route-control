export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeAddress(address: string): string {
  return normalizeText(address);
}

export function extractBrazilianCep(address: string): string | null {
  const match = address.match(/\b(\d{5})-?(\d{3})\b/);
  if (!match) {
    return null;
  }
  return `${match[1]}${match[2]}`;
}

export function extractStreetNumber(address: string): string | null {
  // Procura número predial típico após vírgula ou espaço (ex.: "Rua Augusta, 2150" ou "Av Paulista 1000")
  const afterComma = address.match(/,\s*(?:n[º°.]?\s*)?(\d{1,6})\b/i);
  if (afterComma) {
    return afterComma[1];
  }
  const withoutCep = address.replace(/\b\d{5}-?\d{3}\b/g, '');
  const standalone = withoutCep.match(/\b(\d{1,6})\b/);
  return standalone ? standalone[1] : null;
}
