// The university pack's arithmetic, as real code. Used by the page and by the tests.
const TIERS = { step: 35, tiers: 4, then: 50 };
// People for one room. With 15 allowed above a step, the next person is added at 50, 85, 120 and 155 students. After that, one more for each 50.
function roomNeeds(n, more = 15) {
  if (!Number.isInteger(n) || n < 0) throw Error('How many students? Not known yet'); // unknown is never zero
  if (!Number.isInteger(more) || more < 0 || more > TIERS.then) throw Error('Allow 0 to 50 more'); // above 50 a step would be skipped
  if (n === 0) return 0;
  for (let k = 1; k <= TIERS.tiers; k++) if (n <= k * TIERS.step + Math.max(0, more - 1)) return k;
  return TIERS.tiers + Math.max(1, Math.ceil((n - TIERS.step * TIERS.tiers) / TIERS.then));
}
// An exam is counted room by room. The rooms must add up to the class.
function examNeeds(rooms, students, more = 15) {
  const sum = rooms.reduce((a, b) => a + b, 0); if (sum !== students) throw Error(`The rooms hold ${sum}, the class has ${students}`);
  return rooms.reduce((a, n) => a + roomNeeds(n, more), 0);
}
// Every number is checked at the door. Text, a missing value, a negative or an endless number is refused, never guessed.
const minutes = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw Error(`${what} must be a number, 0 or more`); return v; };
// Minutes between two exams for one person: duty after the first, the walk, duty before the second.
function gapNeeded({ after = 15, before = 15, walk = 15, sameBuilding = false } = {}) { return minutes(after, 'Time after') + minutes(before, 'Time before') + (sameBuilding === true ? 0 : minutes(walk, 'Walking time')); }
// Hours a request stays open. Moving hours must be decided 48 hours before the exam. A request needs at least 1 hour.
function stayOpen(hoursToExam, moving = false) { minutes(hoursToExam, 'Time until the exam'); const h = Math.min(24, hoursToExam - 24, moving ? hoursToExam - 48 : Infinity); return h < 1 ? 0 : h; }
// Who has said yes. Each role by a different, known person, all active, all for the version that counts now.
function allAgreed(needed, votes, version) {
  if (!needed.length || new Set(needed).size !== needed.length) throw Error('Each role is needed once');
  const good = votes.filter(v => v.active === true && v.version === version && Number.isInteger(v.person) && v.person > 0), pick = (roles, used) => !roles.length || good.some(v => v.role === roles[0] && !used.includes(v.person) && pick(roles.slice(1), [...used, v.person]));
  return pick(needed, []); // a stray extra yes neither helps nor blocks
}
const DAY_MINUTES = 1440, WEEK_LIMIT = 1200;
// A shift above 20 hours. A yes never adds hours, it makes room: first grading that isn't needed any more, then grading that moves to another week.
function makeRoom({ hoursToExam, load, shift, notNeeded = 0, canMove = 0, limit = WEEK_LIMIT }) {
  [hoursToExam, load, shift, notNeeded, canMove, limit].forEach(v => minutes(v, 'Every value'));
  if (shift < 1 || shift > DAY_MINUTES) throw Error('A shift is 1 minute to 1 day'); if (limit > WEEK_LIMIT) throw Error('Nobody can raise the 20 hours'); if (notNeeded + canMove > load) throw Error('More grading than there is'); if (shift > limit) return { ok: false, why: 'Longer than a whole week' };
  const over = load + shift - limit; if (over <= 0) return { ok: true, giveBack: 0, move: 0 }; if (!stayOpen(hoursToExam)) return { ok: false, why: 'Too late to ask' };
  const giveBack = Math.min(over, notNeeded), move = over - giveBack; if (!move) return { ok: true, giveBack, move: 0 };
  if (!stayOpen(hoursToExam, true)) return { ok: false, why: 'Hours can only move 48 hours before. See other shifts' };
  return move <= canMove ? { ok: true, giveBack, move } : { ok: false, why: 'Not enough grading left to move. See other shifts' };
}
// Minutes really worked, from scans in any order. A scan that can't be true never counts: someone looks. Doubles count once. Out and in at the same minute is no break.
function worked(scans) {
  const fine = x => (x.dir === 'in' || x.dir === 'out') && Number.isFinite(x.at) && x.at >= 0; let look = scans.some(x => !fine(x)), since = null, sum = 0;
  const left = [...new Map(scans.filter(fine).map(x => [x.at + x.dir, x])).values()].sort((a, b) => a.at - b.at);
  while (left.length) { const same = left.filter(x => x.at === left[0].at), want = since === null ? 'in' : 'out', x = same.find(y => y.dir === want) || same[0]; left.splice(left.indexOf(x), 1); if (x.dir !== want) look = true; else if (x.dir === 'in') since = x.at; else { sum += x.at - since; since = null; } }
  return { minutes: sum, look: look || since !== null };
}
// Money for minutes at the rates that were valid, rounded once. rates = [{ from, cents }], from in the same minutes as start.
function costOf(rates, start, mins) {
  minutes(mins, 'Time'); const r = [...rates].sort((a, b) => a.from - b.from); let sum = 0; if (mins && !(r.length && r[0].from <= start)) throw Error('No pay rate for that day');
  r.forEach((x, i) => { const a = Math.max(start, x.from), b = Math.min(start + mins, i + 1 < r.length ? r[i + 1].from : Infinity); if (b > a) sum += (b - a) * x.cents; }); return Math.round(sum / 60);
}
if (typeof module !== 'undefined') module.exports = { roomNeeds, examNeeds, gapNeeded, stayOpen, allAgreed, makeRoom, worked, costOf };
