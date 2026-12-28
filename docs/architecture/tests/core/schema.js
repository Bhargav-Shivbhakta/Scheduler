// One database for every test. Times are whole minutes since Monday 0:00 of week 0. A week is 10,080 minutes.
const TABLES = `
create table person(id int primary key, merged int);
create table session(token text primary key, person int, until int);
create table job(id serial primary key, person int, dept int, kind text check(kind in('isa','ta')), starts int, ends int);
create table role(person int, role text check(role in('prof','coord','univ')), scope int, starts int default 0, ends int default 1000000, primary key(person,role,scope));
create table cert(person int primary key, until int);
create table setting(name text primary key, on_ bool);
create table rate(person int, starts int, cents int check(cents between 1 and 100000), primary key(person,starts));
create table fund(dept int primary key, given int, ceil int, held int default 0, spent int default 0, check(held>=0 and spent>=0 and held+spent<=given));
create table course(id int primary key, dept int, prof int); create table enrolled(person int, course int, primary key(person,course));
create table exam(id int primary key, course int, rev int default 1, state text default 'draft' check(state in('draft','on','off')), starts int, mins int check(mins between 1 and 1440), students int);
create table room(id int primary key, exam int, building text, students int, need int, lead int, lead_rev int);
create table shift(id serial primary key, exam int, room int, person int, ok_rev int, first_until int, hold int, done bool default false);
-- the only place where time is counted. planned = promised, actual = happened, gone = given back
create table ledger(id serial primary key, person int not null, wk int not null, kind text not null check(kind in('shift','backup','grading','contract','class','lead')), course int, exam int, shift int, mins int not null check(mins>=0), duty int8range, building text, spare bool default false, state text not null default 'planned' check(state in('planned','actual','gone')));
create unique index one_per_shift on ledger(shift,person) where state<>'gone' and kind='shift';
create table bill(id serial primary key, dept int, shift int, person int, held int default 0, spent int default 0, short int default 0, mins int default 0, starts int, state text default 'held' check(state in('held','paid','gone')));
-- time a student writes down for grading. Nothing is deleted: a correction adds a new version
create table entry(id serial primary key, person int, course int, starts int, mins int check(mins between 1 and 1440), ledger int, bill int, state text default 'sent' check(state in('sent','yes','no','replaced')), reason text, old int);
create table backpay(bill int primary key, estimate int, final int, ver int default 0);
create table dropped(person int, exam int, primary key(person,exam));
create table queue(id serial, person int, exam int, state text check(state in('interested','verified')), ok_rev int, primary key(person,exam));
create table req(id serial primary key, kind text, asker int, exam int, shift int, rev int default 1, state text default 'open', closes int, data jsonb, needs text[], filed int, answer jsonb);
create table vote(req int, rev int, role text, person int, primary key(req,rev,role,person));
create table posting(id serial, req int, ledger int, mins int, what text);
create table receipt(actor int, op text, key text, print text, answer jsonb, primary key(actor,op,key));
create table outbox(id serial primary key, event text, ref int, rev int, person int, body text, tries int default 0, state text default 'new', unique(event,ref,rev,person));
create table timer(name text primary key, at int, rev int, done bool default false);
create table scan(id text primary key, shift int, person int, dir text, at double precision, got int);
create table attend(shift int, person int, mins int, state text check(state in('counted','waiting','look','absent')), led_by int, signed_by int, primary key(shift,person));
create table change(id serial, shift int, person int, before int, after int, reason text not null, by int);
create table history(id serial, actor int, op text, args text, at int);
create table report(person int, wk int, state text default 'open', step int default 0, primary key(person,wk));
create table link(token text primary key, req int, until int, revoked bool default false);
create table cases(id int primary key, reader int, about int[], body text); create table readlog(id serial, person int, case_id int, ok bool);
create table beat(name text primary key, at int);`;
// More than 20 hours can't be promised. What really happened is always written down.
const LIMIT = `create function week_limit() returns trigger language plpgsql as $$ declare s int; begin
  if new.state='planned' and (tg_op='INSERT' or old.state<>'planned' or new.mins>old.mins or new.wk<>old.wk or new.person<>old.person) then select sum(mins) into s from ledger where person=new.person and wk=new.wk and state<>'gone'; if s>1200 then raise exception 'over 20 h' using errcode='23514'; end if; end if; return null; end $$;
create trigger t after insert or update on ledger for each row execute function week_limit();`;
const CASE = `create function read_case(c int) returns text language plpgsql security definer set search_path=public as $$ declare w int := nullif(current_setting('app.person',true),'')::int; t text; begin
  select body into t from cases where id=c and reader=w and not(w=any(about)) and univ=nullif(current_setting('app.univ',true),'')::int; insert into readlog(person,case_id,ok,univ) values(w,c,t is not null,nullif(current_setting('app.univ',true),'')::int); return t; end $$;`;
async function build(root, off = {}) {
  await root.query("drop schema public cascade; create schema public; create extension if not exists btree_gist; do $$ begin if not exists(select from pg_roles where rolname='quarters_app') then create role quarters_app login password 'test'; end if; end $$; alter role quarters_app set deadlock_timeout='40ms'; grant usage on schema public to quarters_app");
  await root.query(TABLES); if (!off.overlap) await root.query("alter table ledger add constraint two_places exclude using gist(person with =, duty with &&) where (state<>'gone' and duty is not null)"); if (!off.limit) await root.query(LIMIT);
  const names = (await root.query("select tablename from pg_tables where schemaname='public'")).rows.map(r => r.tablename);
  for (const t of names) await root.query(`alter table ${t} add column univ int not null default coalesce(nullif(current_setting('app.univ',true),'')::int,1); alter table ${t} enable row level security; create policy p on ${t} using (${off.wall ? 'true' : "univ=nullif(current_setting('app.univ',true),'')::int"}) with check (${off.wall ? 'true' : "univ=nullif(current_setting('app.univ',true),'')::int"}); grant select,insert,update on ${t} to quarters_app`);
  await root.query(CASE); await root.query("grant delete on queue to quarters_app; revoke update on history, change, posting, vote, dropped from quarters_app; revoke all on cases, readlog from quarters_app; grant usage on all sequences in schema public to quarters_app; create index on ledger(person,wk); create index on shift(exam); create index on queue(exam); create index on bill(shift)");
  return names;
}
module.exports = { build };
