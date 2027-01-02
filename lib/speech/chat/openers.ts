import type { PcicLevel } from '@/data/pcic';

import type { ChatAhead, OpenerGroup } from './types';

// Handwritten first messages, typed as she types: short, small letters, no ¿, each a new topic out of nothing. A test checks
// that they use words the app teaches at the level.
export type OpenerSet = Record<OpenerGroup, readonly string[]>;
export const OPENERS: OpenerSet = {
  A1: [
    'mi gato duerme en mi cama... yo no',
    'no hay café en mi casa, día malo',
    'hoy como tacos... y mañana también',
    'qué calor hace hoy...',
    'dónde está mi teléfono? en mi mano...',
    'mi casa está muy sucia, no abro',
    'hay música en la calle, son las seis...',
    'quiero cocinar, pero no sé qué',
    'playa o montaña?',
    'hoy no trabajo, voy a dormir mucho',
    'no puedo dormir... mucho café',
    'mi hermana viene hoy, y no hay comida',
    'el lunes es un día muy largo',
    'perros o gatos?',
  ],
  A2: [
    'perdí el autobús otra vez, hoy camino',
    'compré zapatos nuevos y son pequeños...',
    'ayer cociné sopa... muy mala',
    'llueve y no quiero salir de la cama',
    'mi vecino toca la guitarra... toda la noche',
    'creo que los tacos dulces son mala idea',
    'pizza en el desayuno, sí o no?',
    'quiero aprender a nadar, pero me da miedo',
    'no sé qué ver esta noche...',
    'el gato quiere mi pan, no el suyo',
    'un alumno duerme en mi clase... y yo casi también',
    'quiero viajar, pero no tengo dinero...',
    'ayer cine sola, y me gustó mucho',
    'hoy hace mucho frío, trabajo en la cama',
  ],
  B1: [
    'llevo tres días sin café, me duele todo',
    'soñé con la playa... y era lunes',
    'la lavadora no funciona, otra vez',
    'encontré fotos viejas... qué pelo, no no',
    'creo que hablo más con el gato que con la gente',
    'hoy iba a correr... y llueve, qué pena',
    'mis alumnos dicen que hablo mucho... y yo hablo más',
    'compré de todo en la tienda, menos pan',
    'quién se levanta a las cinco, y por qué?',
    'hoy me perdí en mi propio barrio',
    'quiero aprender algo nuevo, pero no sé qué',
    'el metro estaba lleno, viajé como un taco',
    'creo que la pizza fría es mejor',
    'si llueve otra vez, me quedo en la cama',
  ],
};

export const AHEAD_DAYS = 14;
export const AHEAD_HOUR = 10;

export const openerGroup = (level: PcicLevel): OpenerGroup => (level === 'A1' ? 'A1' : level === 'A2' ? 'A2' : 'B1');

const openerText = (key: string, set: OpenerSet): string => set[key.split(':')[0] as OpenerGroup][Number(key.split(':')[1])];

/** `day` days after `now`, 10:00 local time. */
export function dayAt(now: number, day: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, AHEAD_HOUR, 0, 0, 0).getTime();
}

// `n` openers: first those not used yet; the used ones come back only after all 14 were used.
function pick(group: OpenerGroup, used: string[], n: number, set: OpenerSet): { keys: string[]; used: string[] } {
  const all = set[group].map((_, i) => `${group}:${i}`);
  const kept = all.every((k) => used.includes(k)) ? used.filter((k) => !all.includes(k)) : used;
  const fresh = all.filter((k) => !kept.includes(k));
  return { keys: [...fresh, ...all.filter((k) => kept.includes(k))].slice(0, n), used: kept };
}

export function firstOpener(group: OpenerGroup, used: string[], now: number, set: OpenerSet = OPENERS): ChatAhead {
  const key = pick(group, used, 1, set).keys[0];
  return { at: now, text: openerText(key, set), opener: key };
}

// From the next day on, 14 days: her own messages first, an opener on every other day.
export function planAhead(mine: string[], group: OpenerGroup, used: string[], now: number, set: OpenerSet = OPENERS): { ahead: ChatAhead[]; used: string[] } {
  const own = mine.slice(0, AHEAD_DAYS);
  const picked = pick(group, used, AHEAD_DAYS - own.length, set);
  const items = [...own.map((text) => ({ text })), ...picked.keys.map((key) => ({ text: openerText(key, set), opener: key }))];
  return { ahead: items.map((x, i) => ({ at: dayAt(now, i + 1), ...x })), used: picked.used };
}
