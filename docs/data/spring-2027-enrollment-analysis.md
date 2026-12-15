# Spring 2027 enrollment analysis (SDSU CS + CY)

Source: `Enrollments.xlsx` shared by the CEO on 2026-12-15 (sheet "Spring 27", 61 rows).
The file itself is **not** committed: it contains faculty employee IDs.

## What the file holds

Columns: Subject, Catalog, Component, Descr, Faculty ID, Standard Meeting Pattern,
Time Start, Time End, Facil ID (room), Tot Enrl. Real header is on row 2.

Components: LLC 29, LED 16, LAB 12, LEC 3, TAC 1.

## Exam-relevant sections

- 48 lecture sections (LLC, LED, LEC). LAB and TAC rows are not exams.
- 43 in person, 1,928 students. 5 large lectures are ONLINE (CS 420 70, CS 514 75 ×2,
  CS 577 105, CS 582 60): the professor must confirm in-person exams and give a room.
- 4 lectures have no instructor listed (CS 250 Thursday, two CS 460 sections, CS 561).

## Staffing with the decided tiers (1–30 → 1, 31–70 → 2, 71–110 → 3, 111+ → 4)

| ISAs per exam | Exams |
| --- | --- |
| 1 | 15 |
| 2 | 21 |
| 3 | 7 |
| **Total ISA slots per exam round** | **78** |

Boundary examples: CS 514 (31 students) → 2; CS 583 (70) → 2. Largest: CY 302 (101, PG242)
and CS 576 (96, NE060) → 3. No in-person section exceeds 110 this term.

## ISA-hours

Credit per slot = class length + 30 min, rounded up to the half hour. A midterm round ≈ 179
ISA-hours; a final round (assuming 2-hour finals) ≈ 195.

| Scenario | ISA-hours per semester |
| --- | --- |
| 3 midterms, no final | ≈ 540 |
| 3 midterms + final | ≈ 730 |
| 4 midterms + final | ≈ 910 |

## Import problems found (now import checks in the design pack)

1. No Class Nbr or Section column, so sections can't be matched reliably (two CS 480 sections look alike).
2. Lab sections appear twice (in-person row + ONLINE row, same enrollment): merge, or students are double-counted.
3. Lectures with no instructor.
4. Large ONLINE lectures with no room.
5. Faculty IDs stored as numbers (`123456789.0` (example)): read as text; map to emails; never display.
6. Header on row 2; times are text ("09:30 AM"); "ARR" = no fixed time.

## Other data source

Dr. Roger Whitney's unofficial planner, https://eli.sdsu.edu/schedule/spring/ (generated
2026-11-18): class number, subject/catalog, title/section, room, dates, days/times, instructor;
no enrollment, no final-exam dates; loads its table by script. Ask him for the raw data file.
