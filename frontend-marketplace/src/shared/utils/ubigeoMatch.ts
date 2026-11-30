import { getDepartments, getProvinces, getDistricts } from './ubigeo';

export interface UbigeoMatch {
  department: string;
  province: string;
  district: string;
  ubigeoCode: string;
}

function normalizeText(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(provincia constitucional del|provincia de|departamento de|distrito de|municipalidad de|region|metropolitana)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBestMatch(candidates: string[], options: string[]): string | null {
  const normalizedOptions = options.map((opt) => ({
    raw: opt,
    norm: normalizeText(opt),
  }));

  for (const candidate of candidates) {
    const normCand = normalizeText(candidate);
    if (!normCand) continue;

    const exact = normalizedOptions.find((o) => o.norm === normCand);
    if (exact) return exact.raw;

    const partial = normalizedOptions.find(
      (o) =>
        (o.norm.length > 3 && normCand.includes(o.norm)) ||
        (normCand.length > 3 && o.norm.includes(normCand))
    );
    if (partial) return partial.raw;
  }

  return null;
}

/**
 * Empareja los campos administrativos devueltos por Nominatim/Photon
 * con la jerarquía oficial INEI de `ubigeo-peru.json`.
 */
export function matchUbigeoFromGeocoding(input: {
  state?: string | null;
  province?: string | null;
  city?: string | null;
  suburb?: string | null;
}): UbigeoMatch | null {
  const departments = getDepartments();
  const matchedDept = findBestMatch(
    [input.state ?? '', input.city ?? '', input.province ?? ''],
    departments
  );

  if (!matchedDept) {
    return null;
  }

  const provinces = getProvinces(matchedDept);
  const matchedProv =
    findBestMatch(
      [input.province ?? '', input.city ?? '', input.state ?? ''],
      provinces
    ) ?? (provinces.length === 1 ? provinces[0] : null);

  if (!matchedProv) {
    return null;
  }

  const districts = getDistricts(matchedDept, matchedProv);
  const districtNames = districts.map((d) => d.name);
  const matchedDistName = findBestMatch(
    [input.suburb ?? '', input.city ?? ''],
    districtNames
  );

  if (!matchedDistName) {
    return null;
  }

  const found = districts.find((d) => d.name === matchedDistName);
  if (!found) {
    return null;
  }

  return {
    department: matchedDept,
    province: matchedProv,
    district: found.name,
    ubigeoCode: found.code,
  };
}
