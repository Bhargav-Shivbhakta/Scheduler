// The gate. Every change goes through op(): who is it, seen before, locks in one order, one save with history and messages.
const { Pool } = require('pg'), env = process.env, base = { host: env.PGHOST || '/tmp', port: +(env.PGPORT || 5544), database: env.PGDATABASE || 'postgres' };
const root = new Pool({ ...base, user: env.PGUSER || 'postgres', password: env.PGPASSWORD, max: 20 }), app = new Pool({ ...base, user: 'quarters_app', password: 'test', max: 60 });
const OFF = Object.fromEntries((env.BREAK || '').split(',').filter(Boolean).map(b => [b, true])), NET = +(env.NET || 0); // protections switched off on purpose, by name
class No extends Error { constructor(why, more) { super(why); this.no = true; this.more = more; } }
const no = (why, more) => { throw new No(why, more); }, wait = t => new Promise(r => setTimeout(r, t)), count = { blocked: 0, saves: 0 };
const ORDER = ['exam', 'shift', 'person', 'fund', 'req'], KEY = { fund: 'dept' };
async function op(ctx, name, args, fn) { // ctx = { token or system, now, univ, key }
  for (let i = 0; ; i++) {
    const c = await app.connect(), q = async (t, v) => { if (NET) await wait(NET); return (await c.query(t, v)).rows; }; let step = -1;
    try {
      await q('begin'); await q("select set_config('app.univ',$1,true), set_config('app.person','',true)", [String(ctx.univ || 1)]); let me = 0;
      if (!ctx.system) { const s = (await q('select person from session where token=$1 and until>$2', [ctx.token, ctx.now]))[0]; if (!s) no('Please sign in'); me = s.person; await q("select set_config('app.person',$1,true)", [String(me)]); }
      const print = JSON.stringify(args);
      if (ctx.key) { const r = await q('insert into receipt(actor,op,key,print) values($1,$2,$3,$4) on conflict do nothing returning key', [OFF.receipt ? 0 : me, name, ctx.key, print]); if (!r.length) { const o = (await q('select print,answer from receipt where actor=$1 and op=$2 and key=$3', [OFF.receipt ? 0 : me, name, ctx.key]))[0]; await q('commit'); return o.print === print || OFF.receipt ? o.answer : { ok: false, why: 'This key was used for something else' }; } }
      const h = { q, me, now: ctx.now, one: async (t, v) => (await q(t, v))[0],
        lock: async (kind, ids, how = 'update') => { const k = ORDER.indexOf(kind); if (k < step && !OFF.order) throw Error(`lock order: ${kind} after ${ORDER[step]}`); step = Math.max(step, k); const l = [...new Set(ids.filter(x => x != null))]; if (!OFF.order) l.sort((a, b) => a - b); const out = []; for (const id of l) out.push(...await q(`select * from ${kind} where ${KEY[kind] || 'id'}=$1 for ${how}`, [id])); return out; },
        tell: (event, ref, rev, person, body = '') => person ? q('insert into outbox(event,ref,rev,person,body) values($1,$2,$3,$4,$5) on conflict do nothing', [event, ref, rev, person, body]) : null,
        timer: (n, at, rev = 1) => q('insert into timer(name,at,rev) values($1,$2,$3) on conflict(name) do update set at=excluded.at, rev=excluded.rev, done=false', [n, at, rev]) };
      h.is = async (role, scope, who = me) => !!(await h.one('select 1 from role where person=$1 and role=$2 and scope=$3 and starts<=$4 and ends>$4', [who, role, scope, ctx.now]));
      const more = await fn(h) || {}, answer = { ok: true, ...more };
      await q('insert into history(actor,op,args,at) values($1,$2,$3,$4)', [me, name, print, ctx.now]); if (ctx.key) await q('update receipt set answer=$4 where actor=$1 and op=$2 and key=$3', [OFF.receipt ? 0 : me, name, ctx.key, JSON.stringify(answer)]);
      if (ctx.crash) no('crash'); await q('commit'); count.saves++; return answer;
    } catch (e) {
      await c.query('rollback'); if (e.no) return { ok: false, why: e.message, ...(e.more || {}) };
      if (e.code === '40P01') { count.blocked++; if (i < 10) { await wait(5 + 10 * i * Math.random()); continue; } }
      if (e.code === '23P01') return { ok: false, why: 'Two places at once' }; if (e.code === '23514') return { ok: false, why: /fund/.test(e.message) ? 'No money left' : 'Over 20 hours' }; throw e;
    } finally { c.release(); }
  }
}
const n = async (t, v) => { const r = (await root.query(t, v)).rows[0]; return r ? Number(Object.values(r)[0]) : undefined; }, rows = async (t, v) => (await root.query(t, v)).rows;
module.exports = { root, app, op, no, OFF, n, rows, wait, count };
