/**
 * Textos visibles al usuario: sin marcas de demo/seed ni códigos internos (HU-…).
 */
export function displayRef(value?: string | null): string {
  return (value || '')
    .replace(/\bPQRS-SEED-/gi, 'PQRS-')
    .replace(/\bSEED-PED-/gi, 'PED-')
    .replace(/\bMOD-SEED-/gi, 'MOD-')
    .replace(/-SEED-/gi, '-')
    .replace(/\bSEED-/gi, '')
    .replace(/\bHU-\d+\b/gi, '')
    .replace(/\bNeon\b/gi, '')
    .replace(/\s*\(seed\)\s*/gi, ' ')
    .replace(/\bseed\b/gi, '')
    .replace(/\bdemo\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*[·•]\s*/g, ' - ').replace(/\s+([,:.\-–])/g, '$1')
    .replace(/^[:.\-–]\s*/, '')
    .trim();
}
