/** Lucide outline icons (ISC licence), copied from lucide-static@0.469.0, the design system's pin. */
export type Shape = readonly [
  tag: 'path' | 'rect' | 'circle' | 'polyline' | 'line',
  attrs: Readonly<Record<string, string | number>>,
];

const p = (d: string): Shape => ['path', { d }];
const dot = (cx: number, cy: number, r: number): Shape => ['circle', { cx, cy, r }];
const box = (width: number, height: number, x: number, y: number, rx: number): Shape => [
  'rect',
  { width, height, x, y, rx },
];

export const ICONS = {
  alert: [
    p('m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'),
    p('M12 9v4'),
    p('M12 17h.01'),
  ],
  check: [p('M20 6 9 17l-5-5')],
  info: [dot(12, 12, 10), p('M12 16v-4'), p('M12 8h.01')],
  exams: [
    box(8, 4, 8, 2, 1),
    p('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'),
    p('M12 11h4'),
    p('M12 16h4'),
    p('M8 11h.01'),
    p('M8 16h.01'),
  ],
  slots: [p('M8 2v4'), p('M16 2v4'), box(18, 18, 3, 4, 2), p('M3 10h18'), p('m9 16 2 2 4-4')],
  checkin: [
    box(5, 5, 3, 3, 1),
    box(5, 5, 16, 3, 1),
    box(5, 5, 3, 16, 1),
    p('M21 16h-3a2 2 0 0 0-2 2v3'),
    p('M21 21v.01'),
    p('M12 7v3a2 2 0 0 1-2 2H7'),
    p('M3 12h.01'),
    p('M12 3h.01'),
    p('M12 16v.01'),
    p('M16 12h1'),
    p('M21 12v.01'),
    p('M12 21v-1'),
  ],
  hours: [dot(12, 12, 10), ['polyline', { points: '12 6 12 12 16 14' }]],
  more: [dot(12, 12, 1), dot(19, 12, 1), dot(5, 12, 1)],
  busy: [
    p('M8 2v4'),
    p('M16 2v4'),
    box(18, 18, 3, 4, 2),
    p('M3 10h18'),
    p('m14 14-4 4'),
    p('m10 14 4 4'),
  ],
  bell: [
    p('M10.268 21a2 2 0 0 0 3.464 0'),
    p(
      'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
    ),
  ],
  calendar: [
    p('M11 10v4h4'),
    p('m11 14 1.535-1.605a5 5 0 0 1 8 1.5'),
    p('M16 2v4'),
    p('m21 18-1.535 1.605a5 5 0 0 1-8-1.5'),
    p('M21 22v-4h-4'),
    p('M21 8.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4.3'),
    p('M3 10h4'),
    p('M8 2v4'),
  ],
  pin: [
    p(
      'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0',
    ),
    dot(12, 10, 3),
  ],
  external: [
    p('M15 3h6v6'),
    p('M10 14 21 3'),
    p('M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'),
  ],
  phone: [box(14, 20, 5, 2, 2), p('M12 18h.01')],
  appearance: [
    p('M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4'),
    p('M12 2v2'),
    p('M12 20v2'),
    p('m4.9 4.9 1.4 1.4'),
    p('m17.7 17.7 1.4 1.4'),
    p('M2 12h2'),
    p('M20 12h2'),
    p('m6.3 17.7-1.4 1.4'),
    p('m19.1 4.9-1.4 1.4'),
  ],
  signOut: [
    p('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'),
    ['polyline', { points: '16 17 21 12 16 7' }],
    ['line', { x1: 21, x2: 9, y1: 12, y2: 12 }],
  ],
  privacy: [
    p(
      'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
    ),
    p('m9 12 2 2 4-4'),
  ],
  records: [
    p('M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z'),
    p('M14 2v4a2 2 0 0 0 2 2h4'),
    p('M10 9H8'),
    p('M16 13H8'),
    p('M16 17H8'),
  ],
  access: [
    dot(16, 4, 1),
    p('m18 19 1-7-6 1'),
    p('m5 8 3-3 5.5 3-2.36 3.5'),
    p('M4.24 14.5a5 5 0 0 0 6.88 6'),
    p('M13.76 17.5a5 5 0 0 0-6.88-6'),
  ],
  mail: [box(20, 16, 2, 4, 2), p('m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7')],
} as const satisfies Record<string, readonly Shape[]>;
export type IconName = keyof typeof ICONS;
