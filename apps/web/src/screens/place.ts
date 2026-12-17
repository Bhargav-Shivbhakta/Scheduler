import type { ExamLocation } from '../api/types';
import { fmt, S } from '../copy';

/** "Building · Room" with a Map link, from the organization's locations data. */
export function placeOf(location: ExamLocation) {
  return {
    text: `${location.building} · ${location.room}`,
    mapHref: location.mapUrl,
    mapLabel: S.exams.map,
    mapAria: fmt(S.exams.mapLabel, { building: location.building }),
  };
}
