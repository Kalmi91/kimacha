// The cat that plays while something loads: one drawing and one play for every look, never shared between looks.
// A part: [name, svg, pivot, motion]. Motion: keyframes [share of the loop, value] for rotate (degrees), x, y (points), scale, opacity.
export const SIZE = { width: 240, height: 180 };

const loop = (...values) => values.map((v, i) => [i / (values.length - 1), v]);
const star = (x, y, s, c) => `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="${c}"/>`;
const heart = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 9C-14 0 -10 -11 -4 -10Q-1 -9.500 0 -6Q1 -9.500 4 -10C10 -11 14 0 0 9Z" fill="${c}"/>`;
const flower = (x, y, r, petal, middle, n = 6) =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return `<circle cx="${(x + Math.cos(a) * r).toFixed(1)}" cy="${(y + Math.sin(a) * r).toFixed(1)}" r="${(r * 0.62).toFixed(1)}" fill="${petal}"/>`; }).join('') + `<circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="${middle}"/>`;
const leaf = (x, y, turn, c, s = 1) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" d="M0 0Q6 -11 20 -8Q16 5 0 0Z" fill="${c}"/>`;

// Night: the black cat with the yellow goggles bats at a star that swings from a string, in front of the moon.
function night() {
  const K = '#0a0f1e', P = '#f472b6', Y = '#fde047', W = '#f8fafc';
  return { ms: 2600, parts: [
    ['moon', `<circle cx="112" cy="92" r="74" fill="#c7d2fe"/><path d="M150 28.500A74 74 0 0 1 74 155.500A78 78 0 0 0 150 28.500Z" fill="#a5b4fc"/><circle cx="70" cy="62" r="9" fill="#a5b4fc"/><circle cx="86" cy="42" r="5" fill="#a5b4fc"/><circle cx="58" cy="92" r="6" fill="#a5b4fc"/>${star(24, 40, 9, W)}${star(214, 118, 8, W)}${star(18, 124, 5, Y)}<path d="M28 166H206" stroke="#22d3ee" stroke-width="6" stroke-linecap="round"/>`],
    ['tail', `<path d="M66 158Q34 158 34 132Q34 114 48 112" stroke="#64748b" stroke-width="15" fill="none" stroke-linecap="round"/><path d="M66 158Q34 158 34 132Q34 114 48 112" stroke="${K}" stroke-width="11" fill="none" stroke-linecap="round"/>`, [66, 158], { rotate: loop(-5, 9, -5) }],
    ['star', `<path d="M178 2V60" stroke="${P}" stroke-width="2.500" stroke-linecap="round"/><path d="M178 55L184.500 69L200 71L189 82L191.500 97L178 89.500L164.500 97L167 82L156 71L171.500 69Z" fill="${Y}" stroke="#fb923c" stroke-width="2.500" stroke-linejoin="round"/><circle cx="173" cy="76" r="1.800" fill="${K}"/><circle cx="183" cy="76" r="1.800" fill="${K}"/><path d="M174.500 80.500q3.500 3 7 0" stroke="${K}" stroke-width="1.800" fill="none" stroke-linecap="round"/>`, [178, 0], { rotate: [[0, 10], [0.35, -14], [0.72, 17], [1, 10]] }],
    ['body', `<path d="M62 164Q54 104 92 98Q126 98 128 164Z" fill="${K}"/><ellipse cx="74" cy="161" rx="17" ry="6" fill="${K}"/><path d="M84 112C100 120 112 116 120 108L118 122Q100 128 84 122Z" fill="#fb7185"/><path d="M84 116L66 124L70 134L90 122Z" fill="#fb7185"/>`],
    ['arm', `<path d="M114 128Q132 124 146 104" stroke="${K}" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="147" cy="102" r="8" fill="${K}"/><path d="M143.500 98.500l2.500 4M148.500 97l0 5" stroke="${P}" stroke-width="2" stroke-linecap="round"/>`, [114, 128], { rotate: [[0, 12], [0.2, 10], [0.35, -18], [0.5, 4], [1, 12]] }],
    ['head', `<path d="M72 76L72 40L94 56ZM126 76L128 40L106 56Z" fill="${K}"/><path d="M77 62L77 49L86 56ZM121 62L122.500 49L113 56Z" fill="${P}"/><ellipse cx="100" cy="79" rx="33" ry="29" fill="${K}"/><path d="M67 73Q100 60 133 73V81Q100 68 67 81Z" fill="#d97706"/><circle cx="89" cy="78" r="13" fill="#a5f3fc" stroke="${Y}" stroke-width="4.500"/><circle cx="116" cy="78" r="13" fill="#a5f3fc" stroke="${Y}" stroke-width="4.500"/><circle cx="93.500" cy="77" r="5.500" fill="${K}"/><circle cx="120.500" cy="77" r="5.500" fill="${K}"/><circle cx="95.500" cy="75" r="1.900" fill="${W}"/><circle cx="122.500" cy="75" r="1.900" fill="${W}"/><path d="M100 92h7l-3.500 3.500z" fill="${P}"/><path d="M97 97.500q6.500 6 13 0" stroke="${W}" stroke-width="2.600" fill="none" stroke-linecap="round"/>`, [98, 106], { rotate: [[0, 5], [0.35, -4], [0.72, 6], [1, 5]] }],
  ] };
}

// One line: one red line draws the cat, and the line ends in the ball of wool it plays with.
function line() {
  const L = (d, w = 2.6) => `<path d="${d}" stroke="#D73D28" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return { ms: 3200, parts: [
    ['tail', L('M58 160Q30 160 31 138Q32 120 47 121Q57 123 54 132Q50 138 45 133'), [58, 160], { rotate: loop(0, 7, 0, -4, 0) }],
    ['cat', L('M58 160H84Q66 112 104 92Q92 78 97 62L97 40L113 52Q124 48 135 52L150 41L150 64Q154 84 136 93Q144 100 145 112M84 160H132Q138 146 136 134') + L('M132 160H226') + L('M121.500 75h5l-2.500 2.500zM117 82q3.500 3.500 7 0q3.500 3.500 7 0', 2.2)],
    ['eyes', `<circle cx="113" cy="69" r="3.200" fill="#D73D28"/><circle cx="135" cy="69" r="3.200" fill="#D73D28"/>`, [124, 69], { x: [[0, 2.5], [0.18, 0], [0.5, 4.5], [1, 2.5]], y: [[0, 2], [0.18, 3.5], [0.5, 1], [1, 2]] }],
    ['arm', L('M145 112Q150 124 162 128Q170 131 166 136Q153 141 141 135.500'), [145, 112], { rotate: [[0, -16], [0.1, -16], [0.18, 14], [0.3, 4], [0.75, -16], [1, -16]] }],
    ['ball', `<circle cx="180" cy="144" r="15" stroke="#D73D28" stroke-width="2.600" fill="none"/>` + L('M168 137Q182 134 193 148M166 146Q178 142 186 157M176 130Q188 138 191 153M169 154Q178 160 189 155', 2), [180, 144], { x: [[0, -4], [0.18, -4], [0.5, 30], [0.62, 32], [1, -4]], rotate: [[0, 0], [0.18, 0], [0.5, 130], [0.62, 137], [1, 0]] }],
  ] };
}

// Sweet: the cat pops out of a teacup and heads a heart into the air.
function sweet() {
  const I = '#5A1238', F = '#CDB2F7', D = '#B392EA', P = '#FF8DB8';
  return { ms: 1900, parts: [
    ['saucer', `<ellipse cx="116" cy="166" rx="76" ry="9" fill="#CDB6FA"/><ellipse cx="116" cy="163.500" rx="56" ry="5" fill="#B79CF0"/><path d="M164 108Q198 100 196 126Q193 148 158 146" stroke="${P}" stroke-width="15" fill="none"/><path d="M164 108Q198 100 196 126Q193 148 158 146" stroke="#fff" stroke-width="9" fill="none"/><ellipse cx="116" cy="98" rx="54" ry="10" fill="#9CCB86" stroke="${P}" stroke-width="3"/>`],
    ['cat', `<path d="M82 150Q78 92 116 88Q154 92 150 150Z" fill="${F}"/><path d="M85 66L82 30L107 46ZM147 66L150 30L125 46Z" fill="${F}"/><path d="M90 54L88 39L99 46ZM142 54L144 39L133 46Z" fill="${P}"/><ellipse cx="116" cy="69" rx="36" ry="30" fill="${F}"/><path d="M110 40h12l-2 11h-8zM98 43l7 -2l1 9h-5zM134 43l-7 -2l-1 9h5z" fill="${D}"/><path d="M94 66q6 -8 12 0M126 66q6 -8 12 0" stroke="${I}" stroke-width="3.600" fill="none" stroke-linecap="round"/><ellipse cx="92" cy="77" rx="6.500" ry="4.500" fill="${P}"/><ellipse cx="140" cy="77" rx="6.500" ry="4.500" fill="${P}"/><path d="M112 74h8l-4 4z" fill="${I}"/><path d="M108 81q4 5 8 0q4 5 8 0" stroke="${I}" stroke-width="2.800" fill="none" stroke-linecap="round"/>`, [116, 150], { y: [[0, 2], [0.12, 9], [0.3, -3], [0.62, 7], [1, 2]] }],
    ['cup', `<path d="M62 98Q64 148 92 162H140Q168 148 170 98Q146 109 116 109Q86 109 62 98Z" fill="#fff" stroke="${P}" stroke-width="3" stroke-linejoin="round"/><path d="M98 131q5 -6 10 0M124 131q5 -6 10 0" stroke="${I}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M111 138q5 5 10 0" stroke="${I}" stroke-width="2.800" fill="none" stroke-linecap="round"/><ellipse cx="93" cy="139" rx="6" ry="4" fill="#FFB9D3"/><ellipse cx="139" cy="139" rx="6" ry="4" fill="#FFB9D3"/><path d="M70 111L60 142L72 136L78 145L81 113Z" fill="#8C1049"/><path d="M76 106Q52 84 46 101Q44 118 76 110ZM76 106Q96 90 102 103Q102 118 76 110Z" fill="#B5135B"/><circle cx="76" cy="108" r="6.500" fill="${P}"/>`],
    ['paws', `<ellipse cx="94" cy="107" rx="9.500" ry="7.500" fill="${F}"/><ellipse cx="138" cy="107" rx="9.500" ry="7.500" fill="${F}"/><path d="M91 107v4M97 107v4M135 107v4M141 107v4" stroke="${D}" stroke-width="2" stroke-linecap="round"/>`],
    ['heart', heart(116, 31, 1.75, '#E3317F') + `<ellipse cx="108.500" cy="21" rx="3.400" ry="2.400" fill="#FFC1D8" transform="rotate(-30 108 21)"/>`, [116, 31], { y: [[0, -9], [0.27, 2], [0.32, 2], [0.62, -13], [1, -9]], rotate: [[0, 9], [0.3, 0], [0.62, -12], [1, 9]] }],
    ['small', heart(44, 52, 0.85, P) + heart(188, 46, 1, '#B58CF0') + heart(204, 78, 0.6, P), [116, 50], { opacity: loop(0.35, 1, 0.35), y: loop(3, -3, 3) }],
  ] };
}

// Kitchen radio: the ginger cat lies on the radio, its tail beats the time, and its paw catches at the notes that come out.
function radio() {
  const G = '#D9762B', S = '#B4571A', C = '#FFF3DC', I = '#17332C', Y = '#F2C14E', N = '#C4402F';
  const note = (x, y) => `<path d="M${x} ${y}v-20l13 -4v20" stroke="${N}" stroke-width="3.400" fill="none" stroke-linejoin="round"/><ellipse cx="${x - 4}" cy="${y}" rx="5.200" ry="4" fill="${N}"/><ellipse cx="${x + 9}" cy="${y - 4}" rx="5.200" ry="4" fill="${N}"/>`;
  return { ms: 2400, parts: [
    ['aerial', `<path d="M176 92L206 50" stroke="#5FA88B" stroke-width="4" stroke-linecap="round"/><circle cx="206" cy="50" r="5.500" fill="${Y}"/>`, [176, 92], { rotate: loop(-3, 4, -3, 4, -3) }],
    ['radio', `<path d="M12 170H228" stroke="#A0693F" stroke-width="9" stroke-linecap="round"/><rect x="38" y="88" width="156" height="78" rx="15" fill="#2F7C64"/><rect x="38" y="88" width="156" height="78" rx="15" fill="none" stroke="#5FA88B" stroke-width="3"/><rect x="47" y="97" width="138" height="60" rx="9" fill="#3C8F75"/><circle cx="76" cy="127" r="21" fill="${C}"/><path d="M62 127a14 14 0 0 1 28 0" stroke="#A0693F" stroke-width="2.500" fill="none" stroke-dasharray="1.500 5" stroke-linecap="round"/><path d="M112 108v38M123 108v38M134 108v38M145 108v38" stroke="${Y}" stroke-width="5" stroke-linecap="round"/><circle cx="169" cy="113" r="8" fill="${Y}"/><circle cx="169" cy="140" r="8" fill="${Y}"/><path d="M169 108v5M166 143l3 -3" stroke="#A0693F" stroke-width="2.400" stroke-linecap="round"/>`],
    ['needle', `<path d="M76 127V112" stroke="${N}" stroke-width="3.200" stroke-linecap="round"/><circle cx="76" cy="127" r="3.600" fill="${I}"/>`, [76, 127], { rotate: [[0, -40], [0.25, 20], [0.4, 5], [0.7, 45], [1, -40]] }],
    ['tail', `<path d="M160 82Q186 82 186 104Q186 126 199 128" stroke="${G}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M190 123.500Q193 128 199 128" stroke="${C}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M181 91l10 -2M181 104h10" stroke="${S}" stroke-width="4" />`, [164, 82], { rotate: loop(6, -12, 6, -12, 6) }],
    ['body', `<path d="M70 90Q70 58 108 60Q150 52 172 78Q178 90 166 90Z" fill="${G}"/><path d="M124 60l2 13M138 61l2 13M152 66l0 12" stroke="${S}" stroke-width="5.500" stroke-linecap="round"/><ellipse cx="158" cy="87" rx="17" ry="6.500" fill="${C}"/>`],
    ['arm', `<path d="M68 82Q46 82 36 60" stroke="${G}" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="36" cy="58" r="8" fill="${C}"/>`, [68, 82], { rotate: [[0, 0], [0.3, 0], [0.46, 20], [0.62, -6], [1, 0]] }],
    ['head', `<path d="M61 50L58 16L84 32ZM117 50L121 16L95 32Z" fill="${G}"/><path d="M66 38L65 25L76 32ZM112 38L114 25L103 32Z" fill="#F4A9A0"/><ellipse cx="89" cy="55" rx="33" ry="27" fill="${G}"/><path d="M89 28v11M80 30l1.500 8M98 30l-1.500 8" stroke="${S}" stroke-width="4.500" stroke-linecap="round"/><ellipse cx="88" cy="67" rx="15" ry="11" fill="${C}"/><circle cx="74" cy="53" r="6.500" fill="#fff"/><circle cx="102" cy="53" r="6.500" fill="#fff"/><circle cx="72" cy="52.500" r="3.900" fill="${I}"/><circle cx="100" cy="52.500" r="3.900" fill="${I}"/><path d="M84 61h8l-4 4z" fill="${N}"/><path d="M81 68q3.500 4.500 7 0q3.500 4.500 7 0" stroke="${I}" stroke-width="2.400" fill="none" stroke-linecap="round"/>`, [92, 78], { rotate: loop(3, -4, 3, -4, 3) }],
    ['note', note(36, 46), [36, 40], { y: [[0, 20], [0.45, -6], [0.8, -16], [1, -16]], x: [[0, 2], [0.45, -4], [1, 5]], opacity: [[0, 0], [0.15, 1], [0.7, 1], [0.9, 0], [1, 0]] }],
    ['note2', note(146, 42), [150, 40], { y: [[0, -8], [0.3, -17], [0.35, -17], [0.5, 8], [1, -8]], opacity: [[0, 1], [0.15, 1], [0.3, 0], [0.5, 0], [0.65, 1], [1, 1]] }],
  ] };
}

// Race day: the cat is a racing car (ears, tail, whiskers), and it chases a little wind-up mouse car.
function race() {
  const O = '#FF5A1F', D = '#D9430E', K = '#39414D', R = '#E8ECF1', I = '#0E1116';
  const wheel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${K}"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="${R}"/>` + [0, 60, 120].map((a) => `<path d="M${x - r * 0.5} ${y}H${x + r * 0.5}" stroke="${O}" stroke-width="2.600" transform="rotate(${a} ${x} ${y})"/>`).join('');
  return { ms: 1800, parts: [
    ['road', `<path d="M8 167H232" stroke="#808995" stroke-width="5" stroke-linecap="round"/>`],
    ['wind', `<path d="M2 92H30M10 112H34M0 132H24" stroke="#808995" stroke-width="4.500" stroke-linecap="round"/>`, [10, 110], { x: loop(6, -6, 6, -6, 6), opacity: loop(1, 0.3, 1, 0.3, 1) }],
    ['tail', `<path d="M44 108Q22 102 25 80Q28 64 42 68" stroke="${O}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M33 69Q37 66.500 42 68" stroke="${R}" stroke-width="9" fill="none" stroke-linecap="round"/>`, [44, 108], { rotate: loop(-7, 9, -7, 9, -7) }],
    ['car', `<path d="M76 76L79 44L101 62ZM134 74L128 42L110 60Z" fill="${O}"/><path d="M82.500 64L84 54L92 61ZM127 62L125 52.500L117 60Z" fill="#FFB59A"/><path d="M36 148Q30 106 48 102L66 98Q76 66 106 64Q132 64 142 96Q168 100 172 118Q174 138 168 148Z" fill="${O}"/><path d="M36 148Q34 138 34.500 130H172Q171 142 168 148Z" fill="${D}"/><path d="M33.500 122H112L120 129H60" fill="none" stroke="#fff" stroke-width="5"/><path d="M77 98Q84 74 105 74V98Z" fill="${I}"/><path d="M111 74Q127 75 133 98H111Z" fill="#fff"/><circle cx="123" cy="88" r="7" fill="${I}"/><circle cx="125" cy="85.500" r="2.200" fill="#fff"/><circle cx="88" cy="114" r="11" fill="#fff"/><path d="M84.500 110.500L89.500 107V121" stroke="${I}" stroke-width="3.400" fill="none"/><path d="M166 113q7 -1 8 5q-3 5 -8 2z" fill="#FFB59A"/><path d="M150 124q8 7 17 2" stroke="${I}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M156 113l-17 -4M156 118l-18 1" stroke="${R}" stroke-width="2.600" stroke-linecap="round"/>`, [104, 148], { y: loop(0, -2.5, 0, -1.5, 0, -2.5, 0), rotate: [[0, 0], [0.4, -2.5], [0.55, 1], [1, 0]] }],
    ['back', wheel(66, 149, 16), [66, 149], { rotate: [[0, 0], [1, 720]] , linear: true }],
    ['front', wheel(140, 149, 16), [140, 149], { rotate: [[0, 0], [1, 720]], linear: true }],
    ['mouse', `<path d="M180 148Q166 146 162 156" stroke="#F4A9A0" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M178 156Q178 134 198 134Q214 136 219 156Z" fill="#9AA6B5"/><circle cx="192" cy="134" r="8" fill="#9AA6B5"/><circle cx="192" cy="134" r="4.500" fill="#FFB59A"/><circle cx="207" cy="146" r="4.300" fill="#fff"/><circle cx="208.500" cy="146" r="2.300" fill="${I}"/><circle cx="219" cy="155" r="2.800" fill="#FFB59A"/><path d="M181 128l-7 -6M170.500 125.500l7 -7" stroke="#F2C12E" stroke-width="3.400" stroke-linecap="round"/><circle cx="187" cy="158" r="6.500" fill="${K}"/><circle cx="187" cy="158" r="2.600" fill="${R}"/><circle cx="210" cy="158" r="6.500" fill="${K}"/><circle cx="210" cy="158" r="2.600" fill="${R}"/>`, [198, 160], { x: [[0, 9], [0.3, 3], [0.45, 16], [0.7, 15], [1, 9]], y: loop(0, -2, 0, -2, 0, -2, 0, -2, 0) }],
  ] };
}

// Folk night: the embroidered cat sits among the flowers and reaches for a butterfly that goes round its head.
function folk() {
  const C = '#FFF3E0', R = '#EE3E54', Y = '#F6B93B', P = '#FF9DB0', G = '#2F9E78', L = '#7CC7A0', I = '#3A1418';
  const dots = Array.from({ length: 27 }, (_, i) => `<circle cx="${16 + i * 8}" cy="170" r="2" fill="${G}"/>`).join('');
  const stem = (x, top, bend) => `<path d="M${x} 168Q${x + bend} ${(168 + top) / 2} ${x} ${top}" stroke="${G}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  return { ms: 4200, parts: [
    ['ground', dots],
    ['left', `${stem(38, 122, -6)}${leaf(36, 150, -30, L, 0.9)}<g transform="translate(36 148) scale(-1 1)">${leaf(0, 0, -20, G, 0.9)}</g>${flower(38, 114, 11, Y, R, 8)}<circle cx="38" cy="114" r="3" fill="${C}"/>`, [38, 168], { rotate: loop(-4, 4, -4) }],
    ['right', `${stem(206, 132, 6)}${leaf(207, 156, -25, G, 0.9)}<g transform="translate(205 152) scale(-1 1)">${leaf(0, 0, -25, L, 0.9)}</g><path d="M194 132Q190 112 198 108L206 117L214 108Q222 112 218 132Q206 142 194 132Z" fill="${P}"/><path d="M200 130Q200 118 206 116Q212 118 212 130Q206 135 200 130Z" fill="${R}"/>`, [206, 168], { rotate: loop(4, -4, 4) }],
    ['tail', `<path d="M146 158Q180 160 178 134Q176 120 164 122" stroke="${C}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M170 121.500Q167 121 164 122" stroke="${R}" stroke-width="11" fill="none" stroke-linecap="round"/>`, [146, 158], { rotate: loop(0, 8, 0, -5, 0) }],
    ['body', `<path d="M78 168Q72 104 116 100Q160 104 154 168Z" fill="${C}"/><ellipse cx="94" cy="165" rx="15" ry="7" fill="${C}"/><ellipse cx="138" cy="165" rx="15" ry="7" fill="${C}"/><path d="M101 164v5M138 164v5M131 164v5M94 164v5" stroke="${R}" stroke-width="2" stroke-linecap="round"/>${leaf(122, 144, -18, G, 0.95)}<g transform="translate(108 144) scale(-1 1)">${leaf(0, 0, -18, G, 0.95)}</g>${flower(115, 142, 8.5, R, Y, 7)}<path d="M92 112Q116 124 141 111" stroke="${R}" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="117" cy="120" r="5" fill="${Y}"/>`],
    ['arm', `<path d="M148 138Q166 126 168 104" stroke="${C}" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="168" cy="102" r="8.500" fill="${C}"/><path d="M164.500 98v4.500M169.500 97.500v4.500" stroke="${R}" stroke-width="2" stroke-linecap="round"/>`, [148, 138], { rotate: [[0, 6], [0.15, -14], [0.3, 4], [0.6, 12], [0.85, 10], [1, 6]] }],
    ['head', `<path d="M80 80L78 42L104 60ZM152 80L154 42L128 60Z" fill="${C}"/><path d="M86 66L85 52L96 60ZM146 66L147 52L136 60Z" fill="${P}"/><ellipse cx="116" cy="82" rx="38" ry="30" fill="${C}"/>${flower(116, 61, 4.5, R, Y, 5)}${leaf(123, 62, 5, G, 0.5)}<g transform="translate(109 62) scale(-1 1)">${leaf(0, 0, 5, G, 0.5)}</g><circle cx="100" cy="82" r="5" fill="${I}"/><circle cx="132" cy="82" r="5" fill="${I}"/><circle cx="101.700" cy="80.200" r="1.700" fill="#fff"/><circle cx="133.700" cy="80.200" r="1.700" fill="#fff"/><circle cx="90" cy="92" r="5.500" fill="${P}"/><circle cx="142" cy="92" r="5.500" fill="${P}"/><path d="M112 89h8l-4 4z" fill="${R}"/><path d="M108 96q4 4.500 8 0q4 4.500 8 0" stroke="${I}" stroke-width="2.600" fill="none" stroke-linecap="round"/>`, [116, 110], { rotate: [[0, 5], [0.15, 7], [0.5, -7], [0.7, -5], [1, 5]] }],
    ['butterfly', `<g transform="translate(116 24)"><path d="M0 2Q-20 -20 -23 -3Q-22 8 0 4ZM0 2Q20 -20 23 -3Q22 8 0 4Z" fill="${Y}"/><path d="M0 4Q-16 6 -14 15Q-7 19 0 6ZM0 4Q16 6 14 15Q7 19 0 6Z" fill="${R}"/><circle cx="-15" cy="-3" r="3" fill="${R}"/><circle cx="15" cy="-3" r="3" fill="${R}"/><path d="M0 -4V11" stroke="${C}" stroke-width="3.400" stroke-linecap="round"/><path d="M0 -4Q-2 -11 -7 -12M0 -4Q2 -11 7 -12" stroke="${C}" stroke-width="1.800" fill="none" stroke-linecap="round"/></g>`, [116, 24], { x: [[0, 58], [0.15, 66], [0.5, -62], [0.7, -48], [1, 58]], y: [[0, 20], [0.15, 44], [0.32, 2], [0.5, 30], [0.7, 8], [0.85, -2], [1, 20]], rotate: [[0, 14], [0.15, -16], [0.5, 12], [0.7, 18], [1, 14]] }],
  ] };
}

export const CATS = { night: night(), line: line(), sweet: sweet(), radio: radio(), race: race(), folk: folk() };
