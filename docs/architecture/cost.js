// Monthly price, estimated. Google list prices, main US region, late 2026. Storage, email and texts are not included.
const SEC = 30 * 86400, IDLE = 0.0000025, WARM = SEC * (IDLE + IDLE / 2); // one warm server: 1 processor and half a GB
// people a day, Postgres machine price, copies (2 = a second one stands by), what Firestore would cost for the same use (from version one of this page)
const SIZE = [[70, 8, 1, 0], [500, 26, 1, 0], [2000, 49, 2, 3], [10000, 99, 2, 18], [50000, 197, 2, 95]];
// 20 calls a person a day, each 0.05 s of processor time; the free monthly amounts are taken off
function price([people, db, copies, fire]) {
  const calls = people * 20 * 30, run = Math.max(0, calls * 0.05 - 180000) * 0.000024 + Math.max(0, calls - 2e6) * 0.4e-6, server = WARM * (people > 9999 ? 2 : 1) + run;
  return { db: db * copies, server, total: db * copies + server, fire: fire + server, copies };
}
if (typeof module !== 'undefined') module.exports = { SIZE, price, WARM };
