QUARTERS, TESTS OF THE DESIGN

One database and one set of actions, used by every test. So every rule has to hold together with all the others.
All people are invented. This is not the app: real sign-in, email, payroll and the screens are not part of it.

You need: Node 22 or newer, and an EMPTY Postgres 16 or newer that you can throw away.
Warning: every test deletes and rebuilds the schema "public" of the database you point it to.

1. npm install
2. PGHOST=localhost PGPORT=5432 PGUSER=postgres PGPASSWORD=... PGDATABASE=quarters_test npm test
The user must be a superuser. The tests create a weak user "quarters_app" and do all the work as that user.

core/schema.js    the tables, the 20 hours, no two places at once, the wall between universities
core/gate.js      the one way in: who is it, seen before, locks in one order, one save
core/shifts.js    exams, shifts, backups, leaving
core/work.js      requests, check-in, pay, reports, messages
core/grading.js   logged time, approval, corrections
core/world.js     the invented people, and 24 checks that count everything again

1-findings.js     the 24 findings of the third audit
2-random.js       random actions, 40 at a time      node 2-random.js [actions] [seed] [people]
3-semester.js     25 situations of a semester, and one whole story
4-walls.js        every table: one university can't reach another. And the arithmetic of rooms
5-size.js         300 people for one spot. Exams of 39 to 300 people, with a crash halfway
6-earlier.js      findings of the first two audits
all.js            everything, then 17 protections switched off one at a time: a named test must notice

BREAK=walk node 1-findings.js    runs with one protection off
NET=1 node 5-size.js             adds one millisecond to every database step
../formulas.js holds the arithmetic. node ../check.js checks the design itself.
