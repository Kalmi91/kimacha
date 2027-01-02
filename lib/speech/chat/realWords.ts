// Real Spanish words that no card of the app has and that are a letter away from one it has ("cedro" / "cerdo"): the green line above
// the field of María's chat (liveFix.ts) must not touch them. Written by hand; the made forms (plural, gender, persons) are worked out there.

/** Verbs, with all their regular forms. */
export const REAL_VERBS = (
  'joder mediar marchar gozar prender esculpir forjar clamar coartar currar gravar abrasar aclamar asfaltar faenar chutar corroer pudrir cejar sobar ' +
  'pecar despojar hallar saldar aplacar becar calar censar testar apestar espirar expiar perecer condecir timar levar asestar encalar cagar ' +
  'oprimir palpar mofar campar colar rodar reventar ceñir serrar loar sorber signar balar vagar despejar comprender chillar gruñir oficiar pestañear carretear chequear chantar jactar lucir yacer trasformar errar agitar captar'
).split(' ');

/** Nouns and adjectives; a word in -o or -or stands for the feminine too. */
export const REAL_WORDS = (
  'ciento cuyo poeta bola quinta quinto occidente pecado silva cabrón sexto mafia buque concejo turco mapuche atlas ético canon opresión suite ' +
  'santidad parra recorte nacho cesión cantero magno senior honra asfalto podio prójimo oasis casis saudí saliente épico índice indice macro marco ' +
  'rocha junior juniors fosa foso dique leche elche sable apto calado laico lector erótico exótico faena chicho credo histeria costero exento ' +
  'torso veraz átomo chasis gaucho enzima cósmico manjar manso maqueta pixel cedro jeque champaña guarida choza estría gala balada certero aries ' +
  'causalidad llano sorbo chama sauna bobina bocha estirpe afectivo peque sacro versa ducado lepra rizo contacte álamo cochino vieira chocho dolo ' +
  'morisco repunte zeta seso coartada cuneta espora pelusa losa mesón obscuro pocho mordaz potrero silbido tacho sedán bajío vulva aorta corbeta ' +
  'apegado notación lego cholo venidero magma bovino mejicano poción sarta vivaz kurdo son peral vocación cacahuete costra zarpa chanta empinado ' +
  'flúor cabezal dispensa dispensar parce sajón ácaro diván falco obscuridad traste plumero púbico saeta bagre cala camisón hache puntal morral ' +
  'óseo carnet chasco jauja sarro empacho deferencia pagador zumo juglar hípico conexo pajar eco seminal áureo burka cacharro ávido seto cera mago ' +
  'majo memento patán poni proprio huno liberto libertar pololo roqueta rastrero sostén triada tríada pella protón curato patera terso estriado ' +
  'gónada mentor nódulo tocho cebar parvo excelso ameba morfo orbe pedrería sien lloro baúl jodería guarida mica nodal servio caca chancha cena ' +
  'bosón doblez molle paca pechera azada azogue chorreo colza espeso gradación caminero cayado saúco glifo solaz dieses diez cantor contante sufí ' +
  'dracma gofre montaraz cazón corsé trasferencia transferencia loza módico sarga erre moruno pandero quilo mojarra chusco pebre ruana cerbero granuja ' +
  'librería cerio trapero vivac yugo biquini piragua tempo rubio arqueta gatera arrollo cal manchú glumas patena patear sordina ápice piyama mofletes ' +
  'desierto líber grisú jubón lelo púnico tábano yagua charretera güiro farro soso lupa solado zenda parro cantador fular harpía partero coco ' +
  'calvado sardana mudez pestaña ánade ceca esquife parvada cejar falo locha palometa nadería castre gradúo güira seto taino zoco dubio flato gubia ' +
  'palpo sabiondo borato chascos puño memez boyero escara tersa quena raperos rapero cantería bañera condado poker póker poster póster hacker ' +
  'mierda culo respecto grand estofado pedo carnets hilado cochinada bogado parrado sufíes inverno'
).split(' ');

/** Forms written out: the vosotros commands, pairs that no rule makes, and names that are often typed without a capital. */
export const REAL_FORMS = (
  'decid venid pedid vivid traed escribid dormid cuidad quepo ciñen ciñe estay haya halla pudre pudren pudrieron pudriendo sones gales janes parres ' +
  'cantara empuñó roda rodas sostenes predico compete competes competen moro dolos ando juste meces supón calen cales colan medo molo sones ' +
  'acosta esteban fernando moscú thomas chiapas amazon martha ochoa cauca massa canada canadá elías warren felix félix borja ethan villar nokia paola ' +
  'ghana lanka qaeda charly lanús donna sabrina tampico quinn tovar dakar ceballos reyna julius nuñez núñez valera bayer nigel shane alves mikel ' +
  'celso papúa apollo gustav agnes álava caixa camus tunja gabón cortez zambia mirza zubia calvados echos harte elles cambó'
).split(' ');
