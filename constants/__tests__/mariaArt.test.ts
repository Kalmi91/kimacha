import fs from 'node:fs';

import { mariaArtFor } from '@/constants/lookArt';
import { SKINS } from '@/constants/Skins';

describe("María's portrait", () => {
  it('every look has its own drawing', () => {
    const looks = [...new Set(Object.values(SKINS).flatMap((s) => (s.look ? [s.look] : [])))];
    const source = fs.readFileSync('constants/lookArt.ts', 'utf8');
    for (const look of looks) {
      expect(mariaArtFor(look, 'light')).toBeTruthy();
      expect(source).toContain(`${look}: require('../assets/looks/maria-${look}.webp')`);
      expect(fs.statSync(`assets/looks/maria-${look}.webp`).size).toBeLessThanOrEqual(20 * 1024);
    }
  });
});
