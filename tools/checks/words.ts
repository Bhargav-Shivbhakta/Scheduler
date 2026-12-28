import type { RepoFile, Violation } from './types';

/** School words live in packs/ and in the screens. Engines and the ground use general words, so they work for other customers too. */
const SCHOOL = ['isa', 'isas', 'ta', 'tas', 'exam', 'exams', 'professor', 'professors', 'student', 'students', 'semester', 'semesters', 'syllabus', 'midterm', 'midterms', 'proctor', 'proctors', 'proctoring', 'faculty', 'campus'];

export function findSchoolWords(file: RepoFile): Violation[] {
  if (file.text === null || !/^(engines|platform|shared)\/.*\.(ts|sql)$/.test(file.path)) return [];
  return file.text.split('\n').flatMap((line, i) => {
    const parts = line.replace(/(ISA|TA)s(?![a-z])/g, '$1').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/);
    const word = parts.find((p) => SCHOOL.includes(p));
    return word ? [{ check: 'words', file: file.path, line: i + 1, message: `"${word}" is a school word and belongs in packs/` }] : [];
  });
}
