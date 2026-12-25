// NGAM! — every challenge, as data. The engine knows a handful of KINDS; a new challenge is usually one more line here.
// kind   solo kinds, played and measured on each phone: stop blind hold reflex angle half dots number colour taps pour
//        report (do it for real, type the number), find (race), bring (vote for the best), last (last one in wins)
//        buzzer / word (imposter), plate (auction), name / bidstop (bida)
// bet    three limits for "how close will you be?" (loose, tight, crazy). No bet = guess who wins instead.
// better 'near' the target, 'low' or 'high'
export const PACKS = { phone: 'Phone only', talk: 'Talk and bluff', move: 'Get up and find', things: 'Real things' };
export const ITEMS = { scale: 'Kitchen scale', ruler: 'Ruler or tape', paper: 'Paper and pen', coins: 'Coins', bottle: 'Water bottle', cup: 'Cup', food: 'Fruit or biscuits' };

const pick = (rng, a) => a[Math.floor(rng() * a.length)];
const int = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
const seed = (rng) => 1 + Math.floor(rng() * 1e9);

const COLOURS = ['orange', 'green', 'purple', 'yellow', 'pink', 'blue', 'red', 'brown', 'gold', 'white with writing on it'];
const FINDS = ['older than you', 'that makes a noise', 'soft and round', 'that starts with the letter B', 'that starts with the letter K', 'that starts with the letter S', 'made of wood', 'with a face on it', 'with exactly four legs', 'that you got for free', 'that smells good', 'with a number 7 on it', 'you can see through', 'that fits inside a cup', 'with a zip'];
const BRINGS = ['the most useless thing in this house', 'something that would survive a zombie attack', 'something a grandmother would love', 'the strangest thing you can wear', 'something you should have thrown away years ago', 'the best weapon against a cockroach', 'something that explains your whole personality', 'a gift for someone you do not like', 'something worth less than RM1', 'the fanciest thing in reach'];
const DRAWS = ['a cat riding a motorbike', 'the person on your left', 'a roti canai with feelings', 'an angry durian', 'a chicken crossing the highway', 'your phone, from memory', 'a crocodile at a wedding'];
export const NAMES = ['Malaysian foods', 'kuih', 'countries in Asia', 'things in a kedai runcit', 'fruits', 'Malay movies', 'car brands', 'football players', 'animals with four legs', 'things in a school bag', 'towns in Malaysia', 'cartoon characters', 'things you say to a cat', 'excuses for being late', 'singers', 'things your mother shouts', 'colours', 'apps on your phone', 'drinks at the mamak', 'things that are round'];
export const WORDS = {
  Food: ['Nasi lemak', 'Roti canai', 'Satay', 'Laksa', 'Durian', 'Cendol', 'Burger', 'Maggi goreng', 'Karipap', 'Ais kacang'],
  Places: ['Mamak', 'Airport', 'School', 'Pasar malam', 'Hospital', 'Beach', 'Cinema', 'Petrol station', 'Surau', 'Zoo'],
  Animals: ['Cat', 'Crocodile', 'Monkey', 'Chicken', 'Elephant', 'Cicak', 'Goat', 'Shark', 'Cockroach', 'Parrot'],
  Things: ['Slippers', 'Umbrella', 'Motorbike', 'Fan', 'Pillow', 'Toothbrush', 'Remote control', 'Mirror', 'Rice cooker', 'Helmet'],
  Jobs: ['Teacher', 'Doctor', 'Grab driver', 'Policeman', 'Barber', 'Pilot', 'Farmer', 'Bomoh', 'Chef', 'Football referee'],
  Occasions: ['Hari Raya', 'Wedding', 'Birthday', 'Exam day', 'First day of school', 'Road trip', 'Job interview', 'Camping', 'Power cut', 'Flood'],
};
export const PLATES = {
  'Nasi campur': ['Ayam goreng', 'Sambal sotong', 'Telur masin', 'Ikan keli', 'Kari kambing', 'Sayur kangkung', 'Tempe goreng', 'Udang galah', 'Kuah banjir', 'Ulam and sambal', 'Tulang ikan', 'Papadom', 'Yesterday\'s rice', 'Telur dadar', 'Daging dendeng', 'Bendi', 'Extra rice', 'One single pea'],
  'Mamak at 2 am': ['Roti canai', 'Teh tarik', 'Maggi goreng', 'Ayam tandoori', 'Roti tissue', 'Milo ais', 'Naan cheese', 'Telur separuh masak', 'Kuah campur', 'Roti bom', 'Cold toast', 'Nasi kandar', 'Tosai', 'Cheese on everything', 'A plastic straw', 'Murtabak', 'Sirap bandung', 'The TV remote'],
  'Pasar malam': ['Apam balik', 'Satay', 'Air katira', 'Ayam percik', 'Keropok lekor', 'Takoyaki', 'Laksa', 'Putu bambu', 'Burger special', 'Tebu ais', 'Char kuey teow', 'Popia', 'An empty stick', 'Cendol', 'Fake branded socks', 'Otak-otak', 'Murtabak', 'Melted ice'],
  'Raya table': ['Rendang', 'Ketupat', 'Lemang', 'Kuih tart', 'Serunding', 'Kuah kacang', 'Duit raya', 'Biskut in a Danish tin', 'Sewing kit in a Danish tin', 'Dodol', 'Satay', 'Kerepek', 'Air bandung', 'Nasi impit', 'Lodeh', 'Questions about marriage', 'Kuih bahulu', 'Burnt cookies'],
  'Dream house': ['Swimming pool', 'Huge kitchen', 'Free wifi forever', 'Private cinema', 'Leaky roof', 'Aircond in every room', 'Neighbour with karaoke', 'A cat army', 'Walk-in wardrobe', 'Mango tree', 'Secret room', 'One toilet for ten people', 'Sea view', 'Personal chef', 'Haunted store room', 'Gaming room', 'Bathtub', 'Squeaky gate'],
  'Dream road trip': ['A friend who drives', 'Full tank', 'Good playlist', 'Broken aircond', 'Snacks', 'Sea view stop', 'A baby crying', 'R&R with clean toilet', 'Someone who gets carsick', 'Fresh durian', 'Fast car', 'Traffic jam', 'Hotel with breakfast', 'Lost phone signal', 'Camera', 'Free toll', 'Wet socks', 'Best friend'],
};

const T = [3, 4, 5, 6, 7, 8, 10, 3.33, 4.44, 5.55, 6.66, 7.77, 8.88, 6.5, 9.5];
const s2 = (n) => n.toFixed(2) + ' s';
export const CHALLENGES = [
  // ---- phone only ----
  { id: 'stop', name: 'Stop Ngam', pack: 'phone', kind: 'stop', unit: 's', bet: [0.5, 0.2, 0.05], make: (r) => ({ target: pick(r, T) }), goal: (p) => s2(p.target), how: 'A clock runs on your screen. Stop it exactly on the target.', tip: 'You get one press.' },
  { id: 'blind', name: 'Stop Buta', pack: 'phone', kind: 'blind', unit: 's', bet: [1.5, 0.6, 0.2], make: (r) => ({ target: pick(r, T.filter((x) => x >= 5)) }), goal: (p) => s2(p.target), how: 'The clock disappears after a moment. Keep counting in your head and stop it on the target.', tip: 'No counting out loud.' },
  { id: 'hold', name: 'Tahan Ngam', pack: 'phone', kind: 'hold', unit: 's', bet: [1.5, 0.6, 0.2], make: (r) => ({ target: int(r, 4, 11) }), goal: (p) => p.target + ' seconds', how: 'Hold the button for exactly this long, then let go. No clock at all.', tip: 'It starts when your finger lands.' },
  { id: 'reflex', name: 'Lampu Hijau', pack: 'phone', kind: 'reflex', unit: 'ms', better: 'low', bet: [400, 300, 230], under: true, make: (r) => ({ wait: int(r, 1800, 6000) }), goal: () => 'Wait for green', how: 'The light is red. The moment it turns green, press.', tip: 'Press on red and you are out.' },
  { id: 'angle', name: 'Sudut Ngam', pack: 'phone', kind: 'angle', unit: '°', bet: [12, 6, 2], make: (r) => { let a; do a = int(r, 12, 168); while (a % 45 === 0); return { target: a }; }, goal: (p) => p.target + '°', how: 'Turn the needle to the angle you are given. Nobody shows you the number.', tip: 'The flat line is zero.' },
  { id: 'half', name: 'Potong Dua', pack: 'phone', kind: 'half', unit: '%', bet: [6, 2.5, 0.7], make: (r) => ({ target: 50, seed: seed(r) }), goal: () => 'Two equal halves', how: 'One swipe cuts the kuih in two. Make both pieces the same size.', tip: 'One cut only. Lift your finger and it is done.' },
  { id: 'dots', name: 'Agak Berapa', pack: 'phone', kind: 'dots', unit: '', bet: [14, 6, 1], make: (r) => ({ target: int(r, 19, 78), seed: seed(r) }), secret: 'late', goal: () => 'How many?', how: 'A pile of limes shows for three seconds. Type how many there were.', tip: 'You cannot count them all. Estimate.' },
  { id: 'number', name: 'Teka Nombor', pack: 'phone', kind: 'number', unit: 'tries', better: 'low', bet: [7, 5, 3], under: true, make: (r) => ({ target: int(r, 1, 100) }), secret: true, goal: () => '1 to 100', how: 'Find the hidden number. After every guess you hear higher or lower. Fewest tries wins.', tip: 'Same number of tries? The faster one wins.' },
  { id: 'colour', name: 'Warna Ngam', pack: 'phone', kind: 'colour', unit: 'off', bet: [14, 7, 3], make: (r) => ({ target: [int(r, 0, 359), int(r, 40, 90), int(r, 32, 66)] }), goal: () => 'Remember it', how: 'A colour shows for four seconds. Mix it again from memory.', tip: 'Say the name of the colour in your head.' },
  { id: 'taps', name: 'Kira Tekan', pack: 'phone', kind: 'taps', unit: 'taps', bet: [7, 3, 0], make: (r) => ({ target: int(r, 18, 52) }), goal: (p) => p.target + ' taps', how: 'You have ten seconds to tap exactly this many times. Nothing counts for you.', tip: 'Going over is as bad as going under.' },
  { id: 'pour', name: 'Tuang Ngam', pack: 'phone', kind: 'pour', unit: '%', bet: [10, 4, 1.5], make: (r) => ({ target: int(r, 42, 92) }), goal: () => 'Fill to the line', how: 'Hold to pour the teh tarik. Let go when it reaches the line.', tip: 'It pours faster and faster. You pour once.' },
  // ---- talk and bluff ----
  { id: 'buzzer', name: 'Buzzer Imposter', pack: 'talk', kind: 'buzzer', min: 4, how: 'Everyone is told the same secret time, except the imposter. One by one you stop a hidden clock and everybody sees your time. Then vote.', tip: 'Imposter: copy the others and look calm.' },
  { id: 'word', name: 'Kata Penyamar', pack: 'talk', kind: 'word', min: 3, how: 'Everyone gets the same word, except the imposter. Take turns saying one clue out loud, twice around. Then vote.', tip: 'Too easy a clue tells the imposter your word.' },
  { id: 'plate', name: 'Pinggan RM20', pack: 'talk', kind: 'plate', min: 3, how: 'Everyone has RM20. Things come up one at a time and the highest bid wins. Build the best plate, then vote.', tip: 'You never know what comes next. Five things fit.' },
  { id: 'name', name: 'Namakan', pack: 'talk', kind: 'name', min: 2, make: (r) => ({ topic: pick(r, NAMES) }), how: 'How many can you name in 30 seconds? Promise more than the last person or drop out. The last one left has to do it.', tip: 'Do it: 3 points. Fail: everyone else gets 1.' },
  { id: 'bidstop', name: 'Stop Bida', pack: 'talk', kind: 'bidstop', min: 2, make: (r) => ({ target: pick(r, T) }), how: 'How close can you stop the clock? Promise closer than the last person or drop out. The last one left has to do it.', tip: 'Do it: 3 points. Fail: everyone else gets 1.' },
  // ---- get up and find ----
  { id: 'colourhunt', name: 'Cari Warna', pack: 'move', kind: 'find', time: 60, make: (r) => ({ what: 'something ' + pick(r, COLOURS) }), how: 'Run and find it. First one to press Found it wins.', tip: 'Walk around the furniture, not through it.' },
  { id: 'hunt', name: 'Cari Cepat', pack: 'move', kind: 'find', time: 75, make: (r) => ({ what: 'something ' + pick(r, FINDS) }), how: 'Run and find it. First one to press Found it wins.', tip: 'The others can object, so be ready to defend it.' },
  { id: 'bring', name: 'Bawa Sesuatu', pack: 'move', kind: 'bring', min: 3, time: 90, make: (r) => ({ what: pick(r, BRINGS) }), how: 'Fetch one thing and defend it in one sentence. Then everyone votes for the best.', tip: 'You cannot vote for yourself.' },
  { id: 'leg', name: 'Kaki Satu', pack: 'move', kind: 'last', time: 120, out: 'My foot touched', how: 'Stand on one leg, eyes closed. Last one standing wins.', tip: 'Stay away from sharp corners.' },
  { id: 'blink', name: 'Jangan Kelip', pack: 'move', kind: 'last', time: 90, out: 'I blinked', how: 'Look at each other and do not blink. Last one wins.', tip: 'Be honest. The others are watching your eyes.' },
  { id: 'laugh', name: 'Jangan Gelak', pack: 'move', kind: 'last', time: 120, out: 'I laughed', how: 'Make the others laugh without touching them. Smile with teeth and you are out.', tip: 'Staying silent is allowed, but boring.' },
  // ---- real things ----
  { id: 'cut', name: 'Cut in Half', pack: 'things', kind: 'report', items: ['scale', 'food'], better: 'low', unit: 'g', bet: [25, 10, 2], under: true, time: 240, ask: 'Difference between the two pieces', how: 'Cut your fruit or biscuit in two with one cut. Weigh both pieces. Smallest difference wins.', tip: 'Knife: cut on a board, fingers away. Children use a biscuit.' },
  { id: 'steady', name: 'Barang Paling Ngam', pack: 'things', kind: 'report', items: ['scale'], unit: 'g', bet: [30, 12, 3], time: 180, make: (r) => ({ target: int(r, 8, 90) }), goal: (p) => p.target + ' g', ask: 'What did it weigh?', how: 'Find one single thing that weighs the target. Weigh it only once, at the end.', tip: 'No trying it on the scale first.' },
  { id: 'weigh', name: 'Berat Ngam', pack: 'things', kind: 'report', items: ['scale'], unit: 'g', bet: [100, 40, 10], time: 180, make: (r) => ({ target: int(r, 5, 18) * 50 }), goal: (p) => p.target + ' g', ask: 'What did it all weigh?', how: 'Put things together until you think they weigh the target. Then weigh them all at once.', tip: 'At least three things.' },
  { id: 'water', name: 'Air Ngam', pack: 'things', kind: 'report', items: ['scale', 'cup'], unit: 'ml', bet: [60, 25, 8], time: 150, make: (r) => ({ target: int(r, 6, 24) * 10 }), goal: (p) => p.target + ' ml', ask: 'Weight of the water, in grams', how: 'Pour the target amount of water by eye. Set the empty cup to zero on the scale, then weigh. 1 ml is 1 g.', tip: 'One pour. No topping up.' },
  { id: 'tear', name: 'Koyak Ngam', pack: 'things', kind: 'report', items: ['paper', 'ruler'], unit: 'cm', bet: [3, 1, 0.3], time: 90, make: (r) => ({ target: int(r, 6, 19) }), goal: (p) => p.target + ' cm', ask: 'How long is your strip?', how: 'Tear a strip of paper as long as the target. Measure it only after you stop.', tip: 'Hide the ruler until everyone is done.' },
  { id: 'line', name: 'Garis Ngam', pack: 'things', kind: 'report', items: ['paper', 'ruler'], unit: 'cm', bet: [2, 0.8, 0.2], time: 60, make: (r) => ({ target: int(r, 8, 26) / 2 + 3 }), goal: (p) => p.target + ' cm', ask: 'How long is your line?', how: 'Draw one straight line as long as the target, by hand. Then measure it.', tip: 'One line. No second try.' },
  { id: 'edge', name: 'Tepi Meja', pack: 'things', kind: 'report', items: ['coins', 'ruler'], better: 'low', unit: 'cm', bet: [8, 3, 0.5], under: true, time: 120, ask: 'Gap to the edge', how: 'Slide a coin across the table from the far side. Stop it as close to the edge as you can.', tip: 'It fell off? Press No result.' },
  { id: 'stack', name: 'Menara Syiling', pack: 'things', kind: 'report', items: ['coins'], better: 'high', unit: 'coins', time: 60, ask: 'How many coins high?', how: 'Stack coins with one hand. The tallest tower still standing when time runs out wins.', tip: 'It fell? Start again, there is still time.' },
  { id: 'flip', name: 'Bottle Flip', pack: 'things', kind: 'report', items: ['bottle'], better: 'high', unit: 'landed', time: 60, ask: 'How many landed?', how: 'Flip the bottle. It counts when it lands standing up. Most landings in one minute wins.', tip: 'A third full, lid tight. One bottle? Give everyone ten flips.' },
  { id: 'throw', name: 'Bola Kertas', pack: 'things', kind: 'report', items: ['paper', 'cup'], better: 'high', unit: 'in', time: 90, ask: 'How many went in?', how: 'Roll five paper balls. Three big steps back, throw them into the cup. Most in wins.', tip: 'Leaning over the line does not count.' },
  { id: 'blinddraw', name: 'Lukis Buta', pack: 'things', kind: 'bring', items: ['paper'], min: 3, time: 60, make: (r) => ({ what: pick(r, DRAWS), draw: true }), how: 'Draw it with your eyes closed. Then hold it up and everyone votes for the best.', tip: 'You cannot vote for yourself.' },
];
export const byId = (id) => CHALLENGES.find((c) => c.id === id);
export const SOLO = ['stop', 'blind', 'hold', 'reflex', 'angle', 'half', 'dots', 'number', 'colour', 'taps', 'pour'];

// ---------- small maths shared by the engine, the screens and the tests ----------
export function rngFrom(n) { let s = n >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x, y] = p[i], [u, v] = p[(i + 1) % p.length]; a += x * v - u * y; } return Math.abs(a) / 2; }
// the part of a polygon on the left of the line a → b
export function clip(poly, a, b) {
  const side = ([x, y]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]), out = [];
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], d = side(p), e = side(q); if (d >= 0) out.push(p); if ((d >= 0) !== (e >= 0)) { const t = d / (d - e); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
  return out;
}
// a lumpy kuih around 0,0, about 1 in radius
export function blob(n) {
  const r = rngFrom(n), w = [2, 3, 4, 5].map((k) => [k, (0.26 / k) * (0.5 + r()), r() * 6.283]), sx = 0.72 + r() * 0.5, turn = r() * 6.283;
  return Array.from({ length: 90 }, (_, i) => { const t = (i / 90) * 6.283185, d = 0.8 * (1 + w.reduce((s, [k, a, f]) => s + a * Math.sin(k * t + f), 0)), x = Math.cos(t) * d * sx, y = (Math.sin(t) * d) / Math.sqrt(sx); return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]; });
}
function lab([h, s, l]) {
  s /= 100; l /= 100;
  const f = (n) => { const k = (n + h / 30) % 12, v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const r = f(0), g = f(8), b = f(4), L = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), M = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), S = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * L + 0.7936 * M - 0.0041 * S, 1.978 * L - 2.4286 * M + 0.4506 * S, 0.0259 * L + 0.7828 * M - 0.8087 * S];
}
export function colourGap(a, b) { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * 100; }
