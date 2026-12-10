// The authored A1 reading material of the Spanish practice exam (lib/exam/mock/build.ts, plan es-official, level A1):
// short texts of several sentences with a comprehension question (question and answers in Spanish: the answer is not the
// translation of one sentence), and short signs / notes with the Spanish sentence that explains each. All original,
// Mexican norm, neutral content. The builder picks some by the seed; the right answer's position is shuffled there.
// Since row 487 the A1 paper's first task is one longer story with 5 questions (ES_A1_READING_STORIES); the short texts
// (ES_A1_READING_TEXTS) are kept as data but no longer go on the paper.

export interface A1ReadingText {
  id: string;
  text: string;
  question: string;
  correct: string;
  /** Two wrong answers; each one is built from words that are in the text, so a word search does not find the answer. */
  wrong: [string, string];
}

export interface A1ReadingSign {
  id: string;
  /** The sign or note (what is read). */
  sign: string;
  /** What it means, in Spanish (one of the match options). */
  meaning: string;
}

export const ES_A1_READING_TEXTS: A1ReadingText[] = [
  {
    id: 'ana-semana',
    text: 'Ana vive en Guadalajara con su hermano. Él trabaja en un banco y ella estudia inglés por las tardes. Los sábados van al mercado y compran frutas.',
    question: '¿Qué hace Ana por las tardes?',
    correct: 'Estudia inglés.',
    wrong: ['Trabaja en un banco.', 'Compra frutas en el mercado.'],
  },
  {
    id: 'mensaje-mario',
    text: 'Hola, Pedro: mañana no tengo clase, así que voy a casa de mi abuela. Ella cocina muy bien. Llego a las dos de la tarde y regreso a mi casa a las ocho de la noche. ¿Quieres venir? Mario',
    question: '¿A qué hora regresa Mario a su casa?',
    correct: 'A las ocho de la noche.',
    wrong: ['A las dos de la tarde.', 'A las ocho de la mañana.'],
  },
  {
    id: 'cafe-luna',
    text: 'El Café Luna abre de lunes a viernes, de las ocho de la mañana a las seis de la tarde. Los sábados abre solo hasta las dos. Los domingos está cerrado. El café con leche cuesta treinta y cinco pesos.',
    question: '¿Cuándo está cerrado el café?',
    correct: 'Los domingos.',
    wrong: ['Los sábados.', 'Los lunes.'],
  },
  {
    id: 'casa-gato',
    text: 'Mi casa es pequeña, pero me gusta mucho. Tiene dos cuartos, una cocina y un baño. Delante de la casa hay un jardín con flores rojas. Mi gato duerme siempre en el sofá.',
    question: '¿Dónde duerme el gato?',
    correct: 'En el sofá.',
    wrong: ['En el jardín.', 'En la cocina.'],
  },
  {
    id: 'cumple-sofia',
    text: 'Hoy es el cumpleaños de Sofía. Tiene diez años. Su mamá hace un pastel de chocolate y sus amigos llegan a las cinco con regalos. Después de comer pastel, juegan en el patio.',
    question: '¿Qué hacen los amigos después de comer pastel?',
    correct: 'Juegan en el patio.',
    wrong: ['Hacen un pastel de chocolate.', 'Llegan con regalos.'],
  },
  {
    id: 'aviso-autobus',
    text: 'Aviso: el autobús número doce sale de la estación a las siete y cuarto y llega a la universidad a las siete cincuenta. Si no tiene boleto, puede comprarlo con el conductor. El boleto cuesta diez pesos.',
    question: '¿Cuánto cuesta el boleto?',
    correct: 'Diez pesos.',
    wrong: ['Doce pesos.', 'Cincuenta pesos.'],
  },
];

export const ES_A1_READING_SIGNS: A1ReadingSign[] = [
  { id: 'vacaciones', sign: 'Cerrado por vacaciones del 1 al 15 de agosto.', meaning: 'La tienda no abre en estas fechas.' },
  { id: 'fotos', sign: 'Prohibido tomar fotos.', meaning: 'Aquí no se puede sacar fotografías.' },
  { id: 'bicicleta', sign: 'Se vende bicicleta casi nueva, 800 pesos.', meaning: 'Una persona quiere vender su bicicleta.' },
  { id: 'piso', sign: 'Piso mojado.', meaning: 'Hay que caminar con cuidado.' },
  { id: 'empuje', sign: 'Empuje.', meaning: 'Para abrir la puerta, hay que empujarla.' },
  { id: 'menu', sign: 'Hoy: sopa, pollo y arroz por 70 pesos.', meaning: 'Es el menú del día de un restaurante.' },
  { id: 'silencio', sign: 'Silencio, por favor. Hay examen.', meaning: 'No se debe hacer ruido.' },
  { id: 'ninos', sign: 'Los niños menores de cinco años entran gratis.', meaning: 'Un niño pequeño no paga la entrada.' },
];

/** A question on a story: the right answer and two wrong ones, all Spanish; the wrong ones are made of words of the story. */
export interface A1StoryQuestion {
  question: string;
  correct: string;
  wrong: [string, string];
}

/** Reading task 1 (row 487): ONE longer story (120-150 words) with five questions that follow the order of the text. */
export interface A1ReadingStory {
  id: string;
  title: string;
  text: string;
  questions: A1StoryQuestion[];
}

export const ES_A1_READING_STORIES: A1ReadingStory[] = [
  {
    id: 'sabado-familia',
    title: 'Un sábado en familia',
    text: 'Me llamo Diego y vivo con mi familia en una casa en el centro de Querétaro. Los sábados me gustan mucho. Por la mañana, mi papá hace huevos con frijoles y desayunamos todos juntos en la cocina. Después, mi hermana Carmen va a su clase de música y yo voy al parque con mi perro. A las dos de la tarde comemos en casa de mis abuelos. Mi abuela cocina sopa de verduras y arroz, y mi abuelo siempre está muy contento. Por la tarde vemos una película en la sala. A mi mamá le gustan las películas tristes, pero mi hermana y yo queremos ver una película de animales. Hoy vemos la película de animales, porque es el cumpleaños de Carmen. En la noche comemos tacos y dormimos temprano, porque el domingo vamos a ir al mercado.',
    questions: [
      { question: '¿Quién hace el desayuno los sábados?', correct: 'Su papá.', wrong: ['Su abuela.', 'Su hermana.'] },
      { question: '¿Qué hace Diego después del desayuno?', correct: 'Va al parque con su perro.', wrong: ['Va a una clase de música.', 'Cocina sopa de verduras.'] },
      { question: '¿Dónde comen a las dos de la tarde?', correct: 'En casa de los abuelos.', wrong: ['En la cocina de su casa.', 'En el parque.'] },
      { question: '¿Por qué ven hoy una película de animales?', correct: 'Por el cumpleaños de Carmen.', wrong: ['Porque a su mamá le gustan.', 'Porque mañana es domingo.'] },
      { question: '¿Adónde van a ir el domingo?', correct: 'Al mercado.', wrong: ['Al parque.', 'A casa de los abuelos.'] },
    ],
  },
  {
    id: 'trabajo-paola',
    title: 'El trabajo de Paola',
    text: 'Paola tiene 28 años. Desde este mes trabaja en un hospital grande de Guadalajara. Todos los días toma un café con leche a las seis de la mañana, y a las siete va al hospital. No tiene carro, por eso va en autobús. El viaje es de cuarenta minutos y Paola lee un libro en el camino. En el hospital trabaja con dos amigos, Luis y Andrés. Luis es muy amable y habla mucho, pero Andrés habla poco. A la una, Paola come en la cafetería del hospital con sus amigos. A las tres va a su casa. Por la tarde está en casa, hace la comida y llama a su mamá por teléfono. Su mamá vive en Colima y Paola la visita una vez al mes. Este sábado va a viajar a Colima, porque es el cumpleaños de su mamá.',
    questions: [
      { question: '¿Dónde trabaja Paola?', correct: 'En un hospital de Guadalajara.', wrong: ['En una cafetería de Guadalajara.', 'En un hospital de Colima.'] },
      { question: '¿Qué hace Paola en el camino?', correct: 'Lee un libro.', wrong: ['Toma un café con leche.', 'Llama a su mamá.'] },
      { question: '¿Cómo es Andrés?', correct: 'Habla poco.', wrong: ['Es muy amable.', 'Habla mucho.'] },
      { question: '¿A qué hora va Paola a su casa?', correct: 'A las tres.', wrong: ['A la una.', 'A las siete.'] },
      { question: '¿Por qué va a viajar Paola a Colima este sábado?', correct: 'Por el cumpleaños de su mamá.', wrong: ['Porque va una vez al mes.', 'Porque no tiene carro.'] },
    ],
  },
  {
    id: 'tienda-rosa',
    title: 'La tienda de Rosa',
    text: 'En mi calle hay una tienda pequeña. Es de Rosa, una mujer de sesenta años. La tienda abre todos los días a las siete de la mañana y cierra a las diez de la noche. Rosa vende pan, leche, huevos, refrescos y fruta. Por la tarde, después de la escuela, los niños compran dulces allí. Rosa trabaja con su hijo Martín. Él llega a la tienda a las tres de la tarde, después de sus clases. Martín es joven, sabe mucho de computadoras y quiere vender las cosas de la tienda por internet. Los domingos la tienda está muy tranquila y Rosa lee un libro. Todas las personas de la calle quieren a Rosa, porque es muy amable y siempre pregunta por la familia. Este año Rosa y Martín quieren una tienda más grande.',
    questions: [
      { question: '¿A qué hora abre la tienda?', correct: 'A las siete de la mañana.', wrong: ['A las diez de la noche.', 'A las tres de la tarde.'] },
      { question: '¿Qué compran los niños después de la escuela?', correct: 'Dulces.', wrong: ['Pan y leche.', 'Refrescos y fruta.'] },
      { question: '¿Cuándo llega Martín a la tienda?', correct: 'Después de sus clases.', wrong: ['A las siete de la mañana.', 'Los domingos.'] },
      { question: '¿Qué hace Rosa los domingos?', correct: 'Lee un libro.', wrong: ['Vende cosas por internet.', 'Sabe mucho de computadoras.'] },
      { question: '¿Por qué todas las personas de la calle quieren a Rosa?', correct: 'Porque es muy amable.', wrong: ['Porque vende pan.', 'Porque lee un libro.'] },
    ],
  },
  {
    id: 'vacaciones-tomas',
    title: 'Las vacaciones de Tomás',
    text: 'Tomás vive en la Ciudad de México y trabaja en una oficina. En julio tiene dos semanas de vacaciones y va a viajar a Oaxaca con su amigo Ernesto. Van a ir en autobús, porque es más barato. El viaje es de seis horas. En Oaxaca van a dormir en un hotel pequeño en el centro. Tomás quiere visitar los mercados y comer mole, porque le gusta mucho. A Ernesto le gusta más la playa, por eso después van a ir a Puerto Escondido. Allí van a nadar en el mar y caminar por la playa en la tarde. Tomás no nada muy bien, pero quiere aprender. Antes del viaje, va a comprar un sombrero y una camisa para la playa.',
    questions: [
      { question: '¿Cuánto tiempo de vacaciones tiene Tomás?', correct: 'Dos semanas.', wrong: ['Seis horas.', 'Seis semanas.'] },
      { question: '¿Por qué van en autobús?', correct: 'Porque es más barato.', wrong: ['Porque el viaje es de seis horas.', 'Porque el hotel es pequeño.'] },
      { question: '¿Qué quiere hacer Tomás en Oaxaca?', correct: 'Visitar los mercados y comer mole.', wrong: ['Nadar en el mar.', 'Dormir en la playa.'] },
      { question: '¿A quién le gusta más la playa?', correct: 'A Ernesto.', wrong: ['A Tomás.', 'A los dos.'] },
      { question: '¿Qué va a comprar Tomás antes del viaje?', correct: 'Un sombrero y una camisa.', wrong: ['Mole para Ernesto.', 'Un hotel en la playa.'] },
    ],
  },
];

/** A text with Spanish statements, each decidable from the text: true / false marking (the builder takes 2 true and 2 false). */
export interface A1TrueFalseText {
  id: string;
  text: string;
  /** At least two true and two false statements. */
  statements: { s: string; answer: boolean }[];
}

export const ES_A1_TRUE_FALSE_TEXTS: A1TrueFalseText[] = [
  {
    id: 'biblioteca',
    text: 'La biblioteca de mi barrio abre a las nueve de la mañana. Tiene muchos libros para niños y una sala con mesas grandes. Los jueves hay una hora de cuentos para los más pequeños. La entrada es gratis.',
    statements: [
      { s: 'La biblioteca abre por la mañana.', answer: true },
      { s: 'Hay una hora de cuentos los jueves.', answer: true },
      { s: 'Para entrar hay que pagar.', answer: false },
      { s: 'En la biblioteca no hay libros para niños.', answer: false },
      { s: 'La sala tiene mesas grandes.', answer: true },
    ],
  },
  {
    id: 'viaje-playa',
    text: 'Este fin de semana vamos a la playa con mis primos. Salimos el sábado a las seis de la mañana en autobús. El viaje dura cuatro horas. Llevamos sándwiches, agua y una sombrilla.',
    statements: [
      { s: 'Van a la playa con sus primos.', answer: true },
      { s: 'Salen el domingo.', answer: false },
      { s: 'Viajan en autobús.', answer: true },
      { s: 'El viaje dura una hora.', answer: false },
      { s: 'Llevan agua y sándwiches.', answer: true },
    ],
  },
  {
    id: 'clase-musica',
    text: 'Lucía tiene clase de guitarra los martes y los viernes. La clase empieza a las cinco y termina a las seis. Su maestro se llama Rafael y es muy simpático. Lucía practica en casa todos los días.',
    statements: [
      { s: 'Lucía tiene clase dos veces por semana.', answer: true },
      { s: 'La clase termina a las cinco.', answer: false },
      { s: 'Su maestro es simpático.', answer: true },
      { s: 'Lucía solo toca la guitarra en la clase.', answer: false },
      { s: 'Rafael es el maestro de Lucía.', answer: true },
    ],
  },
  {
    id: 'tienda-ropa',
    text: 'En la tienda de la esquina venden ropa para toda la familia. Esta semana las camisas cuestan doscientos pesos y los zapatos tienen descuento. La tienda está abierta de diez a ocho, todos los días menos el domingo.',
    statements: [
      { s: 'En la tienda venden ropa.', answer: true },
      { s: 'La tienda abre los domingos.', answer: false },
      { s: 'Los zapatos tienen descuento esta semana.', answer: true },
      { s: 'Las camisas cuestan veinte pesos.', answer: false },
      { s: 'La tienda cierra a las ocho.', answer: true },
    ],
  },
];
