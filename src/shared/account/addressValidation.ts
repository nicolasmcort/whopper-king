/**
 * Validación de dirección urbana/rural al estilo Colombia (énfasis Pasto, Nariño).
 * Exige tipo de vía + al menos un número (nomenclatura).
 */

/** Tipos de vía / referencia aceptados (forma canónica para mensajes). */
export const VIA_TYPES = [
  'Calle',
  'Carrera',
  'Diagonal',
  'Transversal',
  'Avenida',
  'Circunvalar',
  'Autopista',
  'Vía',
  'Pasaje',
  'Callejón',
  'Vereda',
  'Kilómetro',
  'Manzana',
  'Corregimiento',
  'Sector',
] as const;

/** Abreviaturas y variantes → se normalizan al validar. */
const VIA_PATTERN =
  /^(calle|cll?\.?|carrera|cra\.?|kra\.?|cr\.?|k\.?|diagonal|diag\.?|dg\.?|transversal|tv\.?|tr\.?|trans\.?|avenida|av\.?|avda\.?|circunvalar|autopista|aut\.?|v[ií]a|pasaje|psj\.?|callej[oó]n|vereda|vda\.?|kil[oó]metro|km\.?|manzana|mz\.?|corregimiento|corr\.?|sector|sect\.?)\b/i;

export const ADDRESS_PLACEHOLDER = 'Ej: Calle 18 # 25-40';

export const ADDRESS_HINT =
  'Obligatorio: tipo de vía (Calle, Carrera, Diagonal, Transversal, Avenida, Vereda, Km…) + número. Ej: Calle 18 # 25-40 - Carrera 27 # 14-30 - Vereda El Rosal Km 3';

export type AddressValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export function validateColombianStreetAddress(raw: string): AddressValidationResult {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (!value) {
    return {
      ok: false,
      message: 'Ingresa la dirección (tipo de vía + número).',
    };
  }

  if (!VIA_PATTERN.test(value)) {
    return {
      ok: false,
      message:
        'La dirección debe empezar con un tipo de vía válido: Calle, Carrera, Diagonal, Transversal, Avenida, Vereda, Km, etc.',
    };
  }

  // Al menos un dígito en la nomenclatura (evita "Calle el país de las maravillas")
  if (!/\d/.test(value)) {
    return {
      ok: false,
      message:
        'Incluye el número de la vía o del inmueble. Ej: Calle 18 # 25-40 o Vereda El Rosario Km 2.',
    };
  }

  // Tras el tipo de vía debe haber algo con dígito (no solo "Calle  ")
  const withoutType = value.replace(VIA_PATTERN, '').trim();
  if (!withoutType || !/\d/.test(withoutType)) {
    return {
      ok: false,
      message: 'Después del tipo de vía indica el número. Ej: Carrera 27 # 14-30.',
    };
  }

  // Muy corta / sin sentido
  if (value.length < 8) {
    return {
      ok: false,
      message: 'La dirección es demasiado corta. Usa el formato completo con número.',
    };
  }

  return { ok: true };
}
