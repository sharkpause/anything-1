export const PRESETS = [
  {
    id: 'kyoto-rain',
    name: 'Kyoto Rain',
    subtitle: 'Hirajoshi marimba & glass chime cascade with portal loop',
    settings: {
      scale: 'hirajoshi',
      root: 2, // D
      octaveOffset: 0,
      bpm: 92,
      gravity: 0.85,
      bounciness: 0.94,
      drag: 0.002,
      reverb: 0.42,
      delay: 0.28,
      volume: 0.78,
    },
    emitters: [
      {
        id: 'em_kr_1',
        x: 210,
        y: 86,
        angle: 1.48,
        speed: 95,
        intervalBeats: 2,
        phase: 1.15,
        enabled: true,
      },
      {
        id: 'em_kr_2',
        x: 690,
        y: 78,
        angle: 1.72,
        speed: 85,
        intervalBeats: 3,
        phase: 1.7,
        enabled: true,
      },
    ],
    bars: [
      // Left cascading marimba & glass stairs descending right
      { id: 'kr_b1', x1: 140, y1: 215, x2: 335, y2: 268, material: 'marimba', restitution: 0.84 },
      { id: 'kr_b2', x1: 310, y1: 355, x2: 495, y2: 408, material: 'glass', restitution: 0.90 },
      { id: 'kr_b3', x1: 470, y1: 470, x2: 610, y2: 506, material: 'marimba', restitution: 0.86 },
      { id: 'kr_b4', x1: 585, y1: 565, x2: 740, y2: 604, material: 'sub', restitution: 0.84 },
      // Right answering bell & chime cascade descending toward portal
      { id: 'kr_b5', x1: 600, y1: 220, x2: 790, y2: 265, material: 'bell', restitution: 0.90 },
      { id: 'kr_b6', x1: 485, y1: 332, x2: 610, y2: 304, material: 'glass', restitution: 0.92 },
      { id: 'kr_b7', x1: 775, y1: 392, x2: 960, y2: 440, material: 'marimba', restitution: 0.88 },
      { id: 'kr_b8', x1: 745, y1: 565, x2: 965, y2: 625, material: 'bell', restitution: 0.90 },
      // Lower accent woodblock
      { id: 'kr_b9', x1: 345, y1: 520, x2: 450, y2: 492, material: 'perc', restitution: 0.96 },
    ],
    wells: [],
    portals: [
      { id: 'kr_p1a', pairId: 'p1', x: 965, y: 655, radius: 32, exitAngle: null, colorIndex: 0 },
      { id: 'kr_p1b', pairId: 'p1', x: 350, y: 82, radius: 28, exitAngle: 1.52, colorIndex: 0 },
    ],
  },
  {
    id: 'clockwork-fugue',
    name: 'Clockwork Fugue',
    subtitle: 'Symmetric opposing emitters playing brass bells and sub plucks',
    settings: {
      scale: 'dorian',
      root: 0, // C
      octaveOffset: 0,
      bpm: 108,
      gravity: 1.0,
      bounciness: 0.98,
      drag: 0.002,
      reverb: 0.34,
      delay: 0.24,
      volume: 0.78,
    },
    emitters: [
      {
        id: 'em_cf_1',
        x: 170,
        y: 112,
        angle: 0.42,
        speed: 225,
        intervalBeats: 2,
        phase: 0.95,
        enabled: true,
      },
      {
        id: 'em_cf_2',
        x: 1030,
        y: 112,
        angle: Math.PI - 0.42,
        speed: 225,
        intervalBeats: 2,
        phase: 0.40,
        enabled: true,
      },
    ],
    bars: [
      // Left upper chevron
      { id: 'cf_b1', x1: 255, y1: 245, x2: 425, y2: 300, material: 'bell', restitution: 0.92 },
      // Right upper chevron
      { id: 'cf_b2', x1: 945, y1: 245, x2: 775, y2: 300, material: 'bell', restitution: 0.92 },
      // Center high marimba bridge
      { id: 'cf_b3', x1: 475, y1: 360, x2: 590, y2: 392, material: 'marimba', restitution: 0.92 },
      { id: 'cf_b4', x1: 725, y1: 360, x2: 610, y2: 392, material: 'marimba', restitution: 0.92 },
      // Mid glass chimes
      { id: 'cf_b5', x1: 295, y1: 455, x2: 430, y2: 495, material: 'glass', restitution: 0.92 },
      { id: 'cf_b6', x1: 905, y1: 455, x2: 770, y2: 495, material: 'glass', restitution: 0.92 },
      // Deep sub-pluck bass floor pair
      { id: 'cf_b7', x1: 405, y1: 595, x2: 595, y2: 625, material: 'sub', restitution: 0.88 },
      { id: 'cf_b8', x1: 795, y1: 595, x2: 605, y2: 625, material: 'sub', restitution: 0.88 },
    ],
    wells: [],
    portals: [
      { id: 'cf_p1a', pairId: 'p1', x: 600, y: 678, radius: 34, exitAngle: null, colorIndex: 0 },
      { id: 'cf_p1b', pairId: 'p1', x: 600, y: 108, radius: 28, exitAngle: 1.57, colorIndex: 0 },
    ],
  },
  {
    id: 'orbital-chimes',
    name: 'Orbital Chimes',
    subtitle: 'Zero-gravity attractor ring woven from glass and brass',
    settings: {
      scale: 'lydian',
      root: 5, // F
      octaveOffset: 0,
      bpm: 84,
      gravity: 0.0,
      bounciness: 0.96,
      drag: 0.001,
      reverb: 0.52,
      delay: 0.34,
      volume: 0.78,
    },
    emitters: [
      {
        id: 'em_oc_1',
        x: 600,
        y: 205,
        angle: -0.26,
        speed: 315,
        intervalBeats: 3,
        phase: 2.0,
        enabled: true,
      },
      {
        id: 'em_oc_2',
        x: 600,
        y: 555,
        angle: Math.PI - 0.26,
        speed: 305,
        intervalBeats: 3,
        phase: 1.1,
        enabled: true,
      },
    ],
    wells: [
      {
        id: 'oc_w1',
        x: 600,
        y: 380,
        radius: 560,
        strength: 0.92,
        polarity: 1,
      },
    ],
    bars: [
      // Outer octagonal acoustic cage angled inward around (600, 380)
      { id: 'oc_b1', x1: 492, y1: 128, x2: 712, y2: 136, material: 'glass', restitution: 0.92 },
      { id: 'oc_b2', x1: 728, y1: 152, x2: 862, y2: 282, material: 'bell', restitution: 0.92 },
      { id: 'oc_b3', x1: 870, y1: 304, x2: 862, y2: 462, material: 'marimba', restitution: 0.92 },
      { id: 'oc_b4', x1: 842, y1: 486, x2: 716, y2: 614, material: 'glass', restitution: 0.92 },
      { id: 'oc_b5', x1: 692, y1: 632, x2: 492, y2: 626, material: 'sub', restitution: 0.90 },
      { id: 'oc_b6', x1: 468, y1: 604, x2: 342, y2: 480, material: 'bell', restitution: 0.92 },
      { id: 'oc_b7', x1: 332, y1: 454, x2: 340, y2: 302, material: 'marimba', restitution: 0.92 },
      { id: 'oc_b8', x1: 358, y1: 274, x2: 478, y2: 148, material: 'glass', restitution: 0.92 },
      // Two inner orbital chime vanes to catch tight elliptical passes
      { id: 'oc_b9', x1: 712, y1: 340, x2: 762, y2: 428, material: 'perc', restitution: 0.95 },
      { id: 'oc_b10', x1: 488, y1: 420, x2: 438, y2: 332, material: 'perc', restitution: 0.95 },
    ],
    portals: [],
  },
  {
    id: 'ricochet-studio',
    name: 'Ricochet Studio',
    subtitle: 'Up-tempo pinball groove with woodblocks and a repulsor bumper',
    settings: {
      scale: 'pentatonic_minor',
      root: 9, // A
      octaveOffset: 0,
      bpm: 124,
      gravity: 0.95,
      bounciness: 1.02,
      drag: 0.002,
      reverb: 0.24,
      delay: 0.22,
      volume: 0.78,
    },
    emitters: [
      {
        id: 'em_rs_1',
        x: 340,
        y: 88,
        angle: 1.25,
        speed: 140,
        intervalBeats: 2,
        phase: 0.85,
        enabled: true,
      },
      {
        id: 'em_rs_2',
        x: 860,
        y: 88,
        angle: 1.89,
        speed: 140,
        intervalBeats: 2,
        phase: 0.35,
        enabled: true,
      },
    ],
    wells: [
      {
        id: 'rs_w1',
        x: 600,
        y: 340,
        radius: 165,
        strength: 0.95,
        polarity: -1,
      },
    ],
    bars: [
      { id: 'rs_b1', x1: 240, y1: 220, x2: 390, y2: 270, material: 'perc', restitution: 0.98 },
      { id: 'rs_b2', x1: 960, y1: 220, x2: 810, y2: 270, material: 'perc', restitution: 0.98 },
      { id: 'rs_b3', x1: 350, y1: 385, x2: 495, y2: 445, material: 'marimba', restitution: 0.95 },
      { id: 'rs_b4', x1: 850, y1: 385, x2: 705, y2: 445, material: 'marimba', restitution: 0.95 },
      { id: 'rs_b5', x1: 215, y1: 495, x2: 365, y2: 530, material: 'bell', restitution: 0.96 },
      { id: 'rs_b6', x1: 985, y1: 495, x2: 835, y2: 530, material: 'bell', restitution: 0.96 },
      { id: 'rs_b7', x1: 365, y1: 590, x2: 560, y2: 642, material: 'sub', restitution: 0.92 },
      { id: 'rs_b8', x1: 835, y1: 590, x2: 640, y2: 642, material: 'sub', restitution: 0.92 },
      { id: 'rs_b9', x1: 540, y1: 205, x2: 660, y2: 205, material: 'perc', restitution: 1.0 },
    ],
    portals: [
      { id: 'rs_p1a', pairId: 'p1', x: 600, y: 668, radius: 34, exitAngle: null, colorIndex: 1 },
      { id: 'rs_p1b', pairId: 'p1', x: 600, y: 82, radius: 28, exitAngle: 1.57, colorIndex: 1 },
    ],
  },
];

export function getPresetById(id) {
  const found = PRESETS.find((p) => p.id === id) || PRESETS[0];
  return JSON.parse(JSON.stringify(found));
}
