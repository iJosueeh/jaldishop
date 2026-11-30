import { describe, it, expect } from 'vitest';
import { matchUbigeoFromGeocoding } from './ubigeoMatch';

describe('matchUbigeoFromGeocoding', () => {
  it('matches Lima / Miraflores correctly', () => {
    const res = matchUbigeoFromGeocoding({
      state: 'Lima Metropolitana',
      province: 'Provincia de Lima',
      suburb: 'Miraflores',
    });
    expect(res).toEqual({
      department: 'LIMA',
      province: 'LIMA',
      district: 'MIRAFLORES',
      ubigeoCode: '150122',
    });
  });

  it('matches Arequipa and Trujillo correctly', () => {
    const aqp = matchUbigeoFromGeocoding({
      state: 'Arequipa',
      province: 'Arequipa',
      suburb: 'Arequipa',
    });
    expect(aqp?.department).toBe('AREQUIPA');
    expect(aqp?.district).toBe('AREQUIPA');

    const tru = matchUbigeoFromGeocoding({
      state: 'La Libertad',
      province: 'Trujillo',
      suburb: 'Trujillo',
    });
    expect(tru?.department).toBe('LA LIBERTAD');
    expect(tru?.province).toBe('TRUJILLO');
    expect(tru?.district).toBe('TRUJILLO');
  });

  it('matches Callao correctly', () => {
    const callao = matchUbigeoFromGeocoding({
      state: 'Callao',
      province: 'Callao',
      suburb: 'Bellavista',
    });
    expect(callao?.department).toBe('CALLAO');
    expect(callao?.district).toBe('BELLAVISTA');
  });
});
