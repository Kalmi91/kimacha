import fs from 'fs';
import path from 'path';

// Brief 14b part B: the changing letters are marked in the conjugation tables of the present and past lessons.
// A mark cell is "" (nothing to highlight) or the form with the highlighted letters in square brackets.

const LESSONS = [
  'indefinido-10-verbos',
  'indefinido-irregular',
  'indefinido-regular',
  'imperfecto',
  'presente-irregular',
  'presente-regular',
  'verbos-diptongo',
  'verbos-reflexivos',
  'verbos-pronominales',
  'tu-usted',
  'ser-estar',
  'estar-gerundio',
  'perifrasis',
  'perifrasis-modales',
  'haber-impersonal-tiempos',
];

type Block = { kind: string; id?: string; rows?: string[][]; marks?: string[][] };

function tables(lesson: string): Block[] {
  const file = path.join(process.cwd(), 'data', 'games', 'grammar', 'es', `${lesson}.json`);
  const j = JSON.parse(fs.readFileSync(file, 'utf8')) as { body: Block[] };
  return j.body.filter((b) => b.kind === 'table');
}

function table(lesson: string, id: string): Block {
  const t = tables(lesson).find((b) => b.id === id);
  if (!t) throw new Error(`no table ${lesson}/${id}`);
  return t;
}

describe('marks in the present and past lessons: shape', () => {
  for (const lesson of LESSONS) {
    it(`${lesson}: every marks table has the shape of rows and each mark minus brackets is its cell`, () => {
      for (const t of tables(lesson)) {
        if (!t.marks) continue;
        const rows = t.rows as string[][];
        expect(t.marks.length).toBe(rows.length);
        t.marks.forEach((mr, r) => {
          expect(mr.length).toBe(rows[r].length);
          mr.forEach((m, c) => {
            if (m === '') return;
            expect(m.replace(/[[\]]/g, '')).toBe(rows[r][c]);
            expect(m).toMatch(/\[[^[\]]+\]/);
            expect(m.split('[').length).toBe(m.split(']').length);
          });
        });
      }
    });
  }
});

describe('marks in the present and past lessons: which tables have them', () => {
  const WITH: Record<string, string[]> = {
    'indefinido-10-verbos': ['ind10-estar', 'ind10-tener', 'ind10-saber', 'ind10-poder'],
    'indefinido-irregular': ['indefinido-fuerte-2', 'indefinido-ser-ir-dar'],
    'indefinido-regular': ['ind-reg-llegar', 'ind-reg-empezar', 'ind-reg-buscar', 'ind-reg-explicar'],
    imperfecto: ['imperfecto-irregular'],
    'presente-irregular': [
      'presente-irregular-go',
      'presente-irregular-fuerte',
      'presente-irregular-zco',
      'presente-irregular-igo',
      'presente-irregular-yo',
      'presente-irregular-epq',
      'presente-irregular-sv',
    ],
    'verbos-diptongo': ['presente-diptongo'],
    'verbos-reflexivos': ['reflexivos-presente'],
    'verbos-pronominales': ['pronominales-presente'],
    'tu-usted': ['tu-usted-formas'],
    'ser-estar': ['estar-presente'],
    'estar-gerundio': ['gerundio', 'estar-presente'],
    perifrasis: ['perifrasis'],
    'perifrasis-modales': ['modales-presente'],
    'haber-impersonal-tiempos': ['haber-tiempos', 'haber-marcadores'],
  };
  const WITHOUT: Record<string, string[]> = {
    'indefinido-10-verbos': ['ind10-ir', 'ind10-ser', 'ind10-mirar', 'ind10-pasar', 'ind10-esperar', 'ind10-necesitar', 'ind10-gustar'],
    // indefinido-fuerte-1 stays without marks: lessonBody.test.tsx (existing, not editable) needs four colours in its row.
    'indefinido-irregular': ['indefinido-fuerte-1'],
    'indefinido-regular': ['indefinido-regular', 'indefinido-regular-2', 'ind-reg-salir', 'ind-reg-ver', 'ind-reg-cerrar'],
    imperfecto: ['imperfecto-regular'],
    'presente-irregular': ['presente-ser-ir'],
    'presente-regular': ['presente-regular'],
    'verbos-pronominales': ['pronominales-resumen'],
    'ser-estar': ['ser-presente'],
  };
  for (const [lesson, ids] of Object.entries(WITH)) {
    it(`${lesson}: marks on ${ids.join(', ')}`, () => {
      for (const id of ids) expect(table(lesson, id).marks).toBeDefined();
    });
  }
  for (const [lesson, ids] of Object.entries(WITHOUT)) {
    it(`${lesson}: no marks on ${ids.join(', ')} (regular, all suppletive or not verb forms)`, () => {
      for (const id of ids) expect(table(lesson, id).marks).toBeUndefined();
    });
  }
});

describe('marks in the present and past lessons: exact marks', () => {
  // [lesson, table id, row, column, expected mark]
  const SPOTS: [string, string, number, number, string][] = [
    ['indefinido-10-verbos', 'ind10-tener', 0, 1, '[tuv]e'],
    ['indefinido-10-verbos', 'ind10-estar', 2, 1, '[estuv]o'],
    ['indefinido-irregular', 'indefinido-fuerte-2', 5, 4, '[dij]eron'],
    ['indefinido-irregular', 'indefinido-fuerte-2', 0, 1, '[pus]e'],
    ['indefinido-irregular', 'indefinido-ser-ir-dar', 2, 1, '[fue]'],
    ['indefinido-regular', 'ind-reg-llegar', 0, 1, 'lle[gu]é'],
    ['indefinido-regular', 'ind-reg-buscar', 0, 1, 'bus[qu]é'],
    ['indefinido-regular', 'ind-reg-empezar', 0, 1, 'empe[c]é'],
    ['imperfecto', 'imperfecto-irregular', 0, 2, '[iba]'],
    ['presente-irregular', 'presente-irregular-go', 0, 2, 'pon[g]o'],
    ['presente-irregular', 'presente-irregular-fuerte', 0, 1, 'ten[g]o'],
    ['presente-irregular', 'presente-irregular-fuerte', 1, 3, 'd[i]ces'],
    ['presente-irregular', 'presente-irregular-zco', 0, 2, 'pare[zc]o'],
    ['presente-irregular', 'presente-irregular-igo', 1, 3, 'o[y]es'],
    ['presente-irregular', 'presente-irregular-yo', 0, 1, 'do[y]'],
    ['presente-irregular', 'presente-irregular-yo', 0, 3, '[sé]'],
    ['presente-irregular', 'presente-irregular-epq', 0, 3, 'qu[ie]ro'],
    ['verbos-diptongo', 'presente-diptongo', 0, 2, 'p[ue]do'],
    ['verbos-diptongo', 'presente-diptongo', 0, 4, 'j[ue]go'],
    ['verbos-diptongo', 'presente-diptongo', 0, 3, 'p[i]do'],
    ['verbos-reflexivos', 'reflexivos-presente', 0, 3, 'me ac[ue]sto'],
    ['verbos-pronominales', 'pronominales-presente', 0, 1, 'me do[y] cuenta'],
    ['tu-usted', 'tu-usted-formas', 0, 2, '[soy]'],
    ['estar-gerundio', 'gerundio', 3, 1, 'le[y]endo'],
    ['estar-gerundio', 'gerundio', 6, 1, '[yendo]'],
    ['ser-estar', 'estar-presente', 0, 1, 'esto[y]'],
    ['haber-impersonal-tiempos', 'haber-tiempos', 0, 1, '[hay]'],
    ['haber-impersonal-tiempos', 'haber-tiempos', 3, 1, '[habr]á'],
  ];
  it('has at least 15 exact marks', () => {
    expect(SPOTS.length).toBeGreaterThanOrEqual(15);
  });
  for (const [lesson, id, r, c, expected] of SPOTS) {
    it(`${lesson}/${id}[${r}][${c}] = ${expected}`, () => {
      expect(table(lesson, id).marks?.[r]?.[c]).toBe(expected);
    });
  }
  it('regular cells stay empty', () => {
    expect(table('presente-irregular', 'presente-irregular-go').marks?.[3]).toEqual(['', '', '', '']);
    expect(table('verbos-diptongo', 'presente-diptongo').marks?.[3]).toEqual(['', '', '', '', '']);
    expect(table('indefinido-regular', 'ind-reg-llegar').marks?.[1]).toEqual(['', '']);
  });
});
