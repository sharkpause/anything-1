export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const SCALES = {
  pentatonic_major: [0, 2, 4, 7, 9],
  pentatonic_minor: [0, 3, 5, 7, 10],
  hirajoshi: [0, 2, 3, 7, 8],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  whole_tone: [0, 2, 4, 6, 8, 10],
};

export const SCALE_LABELS = {
  pentatonic_major: 'Major Pentatonic',
  pentatonic_minor: 'Minor Pentatonic',
  hirajoshi: 'Hirajoshi',
  lydian: 'Lydian',
  dorian: 'Dorian',
  whole_tone: 'Whole Tone',
};

export const MATERIALS = {
  marimba: {
    id: 'marimba',
    label: 'Marimba',
    short: 'Mar',
    restitution: 0.86,
    octaveShift: 0,
  },
  bell: {
    id: 'bell',
    label: 'Brass Bell',
    short: 'Bel',
    restitution: 0.94,
    octaveShift: 0,
  },
  glass: {
    id: 'glass',
    label: 'Glass Chime',
    short: 'Gls',
    restitution: 0.90,
    octaveShift: 1,
  },
  sub: {
    id: 'sub',
    label: 'Sub Pluck',
    short: 'Sub',
    restitution: 0.82,
    octaveShift: -1,
  },
  perc: {
    id: 'perc',
    label: 'Woodblock',
    short: 'Prc',
    restitution: 0.98,
    octaveShift: 0,
  },
};

export const MATERIAL_LIST = ['marimba', 'bell', 'glass', 'sub', 'perc'];

export const MIN_BAR_LENGTH = 36;
export const MAX_BAR_LENGTH = 360;
const TOTAL_DEGREES = 15;

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi) {
  const rounded = Math.round(midi);
  const noteIdx = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${NOTE_NAMES[noteIdx]}${octave}`;
}

export function quantizeDegreeToMidi(degree, scaleKey = 'pentatonic_major', rootIndex = 0, baseOctave = 4) {
  const intervals = SCALES[scaleKey] || SCALES.pentatonic_major;
  const len = intervals.length;
  const d = Math.round(degree);
  const octaveDelta = Math.floor(d / len);
  const scaleIdx = ((d % len) + len) % len;
  const rootMidi = (baseOctave + 1) * 12 + (((Math.round(rootIndex) % 12) + 12) % 12);
  return rootMidi + octaveDelta * 12 + intervals[scaleIdx];
}

export function lengthToNote(lengthPx, options = {}) {
  const {
    scale = 'pentatonic_major',
    root = 0,
    octaveOffset = 0,
    material = 'marimba',
  } = options;

  const mat = MATERIALS[material] || MATERIALS.marimba;
  const clampedLen = clamp(lengthPx, MIN_BAR_LENGTH, MAX_BAR_LENGTH);
  const norm = 1 - (clampedLen - MIN_BAR_LENGTH) / (MAX_BAR_LENGTH - MIN_BAR_LENGTH);
  const degree = Math.round(norm * (TOTAL_DEGREES - 1));

  // Choose base octave so most bars sit around a pleasing register
  const baseOctave = 3 + clamp(Math.round(octaveOffset), -2, 2) + mat.octaveShift;
  const midi = clamp(quantizeDegreeToMidi(degree, scale, root, baseOctave), 28, 108);
  return {
    midi,
    freq: midiToFreq(midi),
    noteName: midiToNoteName(midi),
    degree,
  };
}
