/** How many course colours the design system will define (the palette is still a placeholder). */
export const COURSE_TONES = 8;

/** Stable colour slot (1..8) for a course: the same code gives the same slot everywhere. */
export function courseTone(courseCode: string): number {
  const key = courseCode.replace(/\s+/g, ' ').trim().toUpperCase();
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  }
  return (hash % COURSE_TONES) + 1;
}
