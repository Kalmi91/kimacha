import type { PcicLevel } from '@/data/pcic';

import type { ChatAhead, OpenerGroup } from './types';

// Handwritten first messages, one small problem of María each. A test checks that they use words the app teaches at the level.
export const OPENERS: Record<OpenerGroup, readonly string[]> = {
  A1: [
    'Hola, soy María. Mi gato está en la mesa. ¿Tienes gato?',
    'Hola. No tengo pan para el desayuno. ¿Qué comes tú?',
    'Juan vende tacos hoy. Yo quiero cinco. ¿Es mucho?',
    'Hoy hace mucho calor aquí. ¿Hace calor en tu casa?',
    'No veo mi libro. Estoy triste. ¿Tú lees mucho?',
    'Mi casa está muy sucia hoy. ¿Limpias tu casa mucho?',
    'Hoy hay música en la calle. ¿Te gusta la música?',
    'Hoy quiero cocinar, pero no sé qué. ¿Qué te gusta comer?',
    'Mi teléfono no está bien. Estoy muy triste. ¿Y tú, cómo estás?',
    'Juan quiere un nombre para su perro. ¿Qué nombre te gusta?',
    'Mañana voy a la playa. ¿Qué llevo en mi bolsa?',
    'No puedo dormir por la noche. ¿Tú duermes bien?',
    'Mi hermana viene a mi casa. ¿Tienes una hermana?',
    'Quiero un café, pero no hay leche. ¿Te gusta el café?',
  ],
  A2: [
    'Ayer Juan perdió las llaves de su puesto. ¿Tú pierdes cosas a veces?',
    'Mañana tengo que llevar a unos turistas y estoy nerviosa. ¿Qué lugar les enseño?',
    'Mi vecino toca la guitarra toda la noche. ¿Qué hago con él?',
    'Compré unos zapatos muy bonitos, pero son pequeños. ¿Los devuelvo o no?',
    'Hoy llueve y no quiero salir. ¿Qué haces tú cuando llueve?',
    'Juan quiere vender tacos dulces. Yo creo que es raro. ¿Tú qué piensas?',
    'Mi hermana me invitó a su fiesta, pero tengo mucho trabajo. ¿Voy o no voy?',
    'Ayer cociné una sopa y quedó muy mala. ¿Sabes cocinar algo fácil?',
    'Quiero viajar este verano, pero tengo poco dinero. ¿Adónde puedo ir?',
    'Un alumno mío nunca llega a tiempo. ¿Qué le digo mañana?',
    'Mi gato duerme encima de mis libros. ¿Tienes algún animal en casa?',
    'Quiero aprender a nadar, pero me da miedo. ¿Tú sabes nadar?',
    'Perdí mi autobús y caminé mucho. ¿Cómo vas tú al trabajo?',
    'Juan cumple años el sábado. ¿Qué regalo le compro?',
  ],
  B1: [
    'Juan quiere cambiar su puesto a otra calle y a mí no me gusta la idea. ¿Tú qué harías?',
    'Ayer un turista me preguntó algo de historia y no supe la respuesta. ¿Te ha pasado algo parecido?',
    'Mi hermana dice que trabajo demasiado, y creo que tiene razón. ¿Cómo descansas tú?',
    'Encontré una cartera en el metro con dinero, pero sin nombre. ¿Qué harías tú?',
    'Quieren cerrar la biblioteca de mi barrio y estoy muy enojada. ¿Qué lugar te importa a ti?',
    'Me ofrecieron dar clases por internet, pero no sé si me gusta. ¿Tú qué opinas?',
    'Mi vecina me pidió cuidar a su perro un mes. ¿Tú habrías dicho que sí?',
    'Llevo tres días intentando arreglar la lavadora sin éxito. ¿Se te da bien arreglar cosas?',
    'Mis alumnos dicen que mis clases son largas porque cuento muchas historias. ¿Es malo eso?',
    'Juan me debe dinero desde hace un mes y me da pena pedírselo. ¿Qué le dirías?',
    'Quiero dejar el café por una semana, pero ya me duele la cabeza. ¿Qué costumbre dejarías tú?',
    'Soñé que me iba a vivir a la playa. ¿Dónde te gustaría vivir a ti?',
    'Este domingo tengo un recorrido y anuncian lluvia. ¿Qué haríamos con los turistas?',
    'Encontré fotos viejas y me puse un poco triste. ¿Guardas fotos de cuando eras pequeño?',
  ],
};

export const AHEAD_DAYS = 14;
export const AHEAD_HOUR = 10;

export const openerGroup = (level: PcicLevel): OpenerGroup => (level === 'A1' ? 'A1' : level === 'A2' ? 'A2' : 'B1');

const openerText = (key: string): string => OPENERS[key.split(':')[0] as OpenerGroup][Number(key.split(':')[1])];

/** `day` days after `now`, 10:00 local time. */
export function dayAt(now: number, day: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, AHEAD_HOUR, 0, 0, 0).getTime();
}

// `n` openers: first those not used yet; the used ones come back only after all 14 were used.
function pick(group: OpenerGroup, used: string[], n: number): { keys: string[]; used: string[] } {
  const all = OPENERS[group].map((_, i) => `${group}:${i}`);
  const kept = all.every((k) => used.includes(k)) ? used.filter((k) => !all.includes(k)) : used;
  const fresh = all.filter((k) => !kept.includes(k));
  return { keys: [...fresh, ...all.filter((k) => kept.includes(k))].slice(0, n), used: kept };
}

export function firstOpener(group: OpenerGroup, used: string[], now: number): ChatAhead {
  const key = pick(group, used, 1).keys[0];
  return { at: now, text: openerText(key), opener: key };
}

// From the next day on, 14 days: her own messages first, an opener on every other day.
export function planAhead(mine: string[], group: OpenerGroup, used: string[], now: number): { ahead: ChatAhead[]; used: string[] } {
  const own = mine.slice(0, AHEAD_DAYS);
  const picked = pick(group, used, AHEAD_DAYS - own.length);
  const items = [...own.map((text) => ({ text })), ...picked.keys.map((key) => ({ text: openerText(key), opener: key }))];
  return { ahead: items.map((x, i) => ({ at: dayAt(now, i + 1), ...x })), used: picked.used };
}
