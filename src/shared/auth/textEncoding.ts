/**
 * Repara nombres que llegaron como mojibake (p. ej. «Muï¿½oz» / «MuÃ±oz»
 * en lugar de «Muñoz») desde Cognito, Google o la API.
 */
export function repairUtf8Label(raw: string): string {
  const text = (raw || '').trim();
  if (!text) return '';

  const looksBroken = /Ã.|Â.|ï¿½|\uFFFD|Ã±|Ã¡|Ã©|Ã­|Ã³|Ãº|Ã‘/.test(text);
  if (!looksBroken) return text;

  // Caso clásico: bytes UTF-8 interpretados como Latin-1/Windows-1252
  try {
    const bytes = Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 0xff);
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    if (
      decoded &&
      decoded !== text &&
      !decoded.includes('\uFFFD') &&
      !/ï¿½/.test(decoded)
    ) {
      return decoded.trim();
    }
  } catch {
    /* ignore */
  }

  return text.replace(/ï¿½/g, '').replace(/\uFFFD/g, '').trim() || text;
}
