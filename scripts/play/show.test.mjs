// node scripts/play/show.test.mjs : every ball in every game has words, a cartoon, and letters our font can draw
import { MODES, MODE_KEYS, ball, fits, move, newGame, pick } from '../../public/play/rules.js';
import { FORMS, FORM_KEYS, has } from '../../public/play/forms.js';
import { cue, headline, isBig, lasts } from '../../public/play/show.js';
import { SCENES } from '../../public/play/scenes.js';
let bad = 0, n = 0; const ok = (name, yes, got) => { n++; if (!yes) { bad++; if (bad < 12) console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got)); } };
let seed = 21; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), LETTERS = /^[!"$&'(),\-./0-9:;?A-Z+ ]+$/, kinds = {}, scenes = {}, who = (names) => names.map((x, i) => ({ id: 'p' + i, name: x }));
const SOUNDS = new Set('whoosh slam thud crash cheer tick click snap fall splash bubble pop gulp quack gobble boing step slap stamp launch hiss honk vroom zip wind party fanfare clang tap cup alarm'.split(' '));

for (const form of FORM_KEYS) for (const mode of MODE_KEYS) for (let g = 0; g < 9; g++) {
  if (!fits(form, mode)) continue;
  const f = FORMS[form], sharp = g / 8; let s = newGame({ form, mode, seed: 3 + g, frames: 10, holes: 9, tap: 7 + (g % 3), players: who(MODES[mode].solo || (MODES[mode].min || 1) < 2 && g % 2 ? ['Ann'] : ['Ann', 'Bo']) }), balls = 0;
  while (s.phase !== 'over' && balls++ < 160) {
    if (s.phase === 'act') { s = move(s, MODES[mode].board.bot(s.g, 'good', rnd)).state; if (balls % 4) balls--; continue; } if (s.phase === 'pick') { s = pick(s, 1 << Math.floor(rnd() * f.n)); continue; }
    const before = s, gutter = rnd() < 0.1; let st = s.set; if (!gutter) for (let k = 0; k < f.n; k++) if (has(st, k) && rnd() < 0.25 + sharp * 0.75) st &= ~(1 << k); if (form === 'texas9' && rnd() < 0.2) st = s.set & (1 << f.king);
    if (mode === 'derby' && g === 8) st = s.sudden ? (s.sudden.round < 3 ? 0 : s.turn ? s.set : 0) : s.p[s.turn].log.length ? s.set : 0; // two bowlers who match each other, to get to sudden death
    const r = ball(s, { standing: st, gutter: gutter && !(mode === 'derby' && g === 8), wood: [] }), name = before.players?.[before.turn]?.name || 'Ann'; s = r.state; const D = cue(r.events, before, s, { name });
    if (!D) { ok('only the end of a game goes unsaid', r.events.every((e) => e.k === 'over') || !r.events.length, [form, mode, r.events]); continue; } const tag = [form, mode, D.kind, D.title];
    kinds[D.kind] = 1; scenes[D.scene] = 1; const S = SCENES[D.scene]; ok('a cartoon for it', S && S.dur > 1 && S.dur < 4.2 && S.hero < S.dur && lasts(D) < 5.2, tag); if (!S) continue;
    ok('a big word our letters can spell', LETTERS.test(String(D.title).toUpperCase()), tag); ok('nothing half said', !/undefined|NaN|null/.test([D.title, D.sub, JSON.stringify(D.strip)].join()), [...tag, D.sub, D.strip]); ok('the score strip has a name and a total', D.strip.name && D.strip.total !== '', D.strip);
    for (const [t, sound] of typeof S.cues === 'function' ? S.cues(D) : S.cues) ok('sounds that exist, while it is on', SOUNDS.has(sound) && t >= 0 && t < S.dur, [D.scene, t, sound]); const loud = (typeof S.cues === 'function' ? S.cues(D) : S.cues).some((q) => q[1] === 'slam'); if (D.tune) ok('a tune has a moment to play', loud, tag);
    ok('the pins add up', (D.left & ~D.before) === 0 && (mode !== 'standard' || D.down === (D.before & ~D.left)), [D.before, D.left, D.down]); ok('the same words as the headline', headline(r.events, s, name).e.k === D.kind, tag);
  }
}
for (const k of ['strike', 'spare', 'ten', 'split', 'count', 'gutter', 'nothing', 'nine', 'twelve', 'made', 'missed', 'hits', 'away', 'perfect', 'done', 'called', 'void', 'matched', 'letter', 'sudden', 'again', 'holed', 'pickup', 'drive', 'allsix', 'fixed', 'tow', 'jackpot', 'scraps', 'half', 'sum']) ok('it came up: ' + k, kinds[k]); for (const k of Object.keys(SCENES)) ok('it was used: ' + k, scenes[k]);
ok('a strike is a big moment and a plain count is not', isBig('strike') && isBig('gutter') && !isBig('count')); console.log(bad ? `${bad} of ${n} lane screen checks failed` : `all ${n} lane screen checks passed`); process.exit(bad ? 1 : 0);
