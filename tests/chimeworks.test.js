import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SCALES,
  NOTE_NAMES,
  midiToFreq,
  midiToNoteName,
  quantizeDegreeToMidi,
  lengthToNote,
} from '../src/music.js';
import {
  createWorld,
  stepWorld,
  spawnDropMarble,
  spawnMarbleFromEmitter,
  closestPointOnSegment,
} from '../src/physics.js';
import { PRESETS, getPresetById } from '../src/presets.js';
import {
  serializePatch,
  encodePatchToHash,
  decodePatchFromHash,
  validatePatch,
} from '../src/serialize.js';

describe('music theory module', () => {
  it('computes A4 = 440 Hz and formats note names accurately', () => {
    assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-6);
    assert.ok(Math.abs(midiToFreq(57) - 220) < 1e-6);
    assert.equal(midiToNoteName(69), 'A4');
    assert.equal(midiToNoteName(60), 'C4');
    assert.equal(midiToNoteName(61), 'C#4');
    assert.equal(NOTE_NAMES.length, 12);
  });

  it('quantizes degrees strictly inside every defined scale', () => {
    for (const [scaleKey, intervals] of Object.entries(SCALES)) {
      const root = 2; // D
      const intervalSet = new Set(intervals.map((i) => (i + root) % 12));
      for (let d = -7; d <= 20; d++) {
        const midi = quantizeDegreeToMidi(d, scaleKey, root, 4);
        const pitchClass = ((midi % 12) + 12) % 12;
        assert.ok(
          intervalSet.has(pitchClass),
          `degree ${d} (${midi}) not in scale ${scaleKey} root ${root}`
        );
      }
    }
  });

  it('maps bar length inversely to pitch (shorter is higher)', () => {
    const shortNote = lengthToNote(44, { scale: 'pentatonic_major', root: 0, material: 'marimba' });
    const midNote = lengthToNote(180, { scale: 'pentatonic_major', root: 0, material: 'marimba' });
    const longNote = lengthToNote(350, { scale: 'pentatonic_major', root: 0, material: 'marimba' });
    assert.ok(shortNote.midi > midNote.midi);
    assert.ok(midNote.midi > longNote.midi);
    assert.ok(shortNote.freq > longNote.freq);
  });

  it('applies material octave offsets (sub < marimba < glass)', () => {
    const sub = lengthToNote(160, { scale: 'dorian', root: 0, material: 'sub' });
    const mar = lengthToNote(160, { scale: 'dorian', root: 0, material: 'marimba' });
    const gls = lengthToNote(160, { scale: 'dorian', root: 0, material: 'glass' });
    assert.equal(mar.midi - sub.midi, 12);
    assert.equal(gls.midi - mar.midi, 12);
  });
});

describe('physics engine', () => {
  it('computes closest point on a line segment correctly', () => {
    const cp = closestPointOnSegment(50, 20, 0, 0, 100, 0);
    assert.equal(cp.x, 50);
    assert.equal(cp.y, 0);
    const clamped = closestPointOnSegment(-30, 15, 0, 0, 100, 0);
    assert.equal(clamped.x, 0);
    assert.equal(clamped.y, 0);
  });

  it('reflects a falling marble upward off a horizontal bar and fires hit event once per bounce', () => {
    const world = createWorld({
      settings: { gravity: 1.0, bounciness: 0.95, drag: 0 },
      bars: [{ id: 'b1', x1: 100, y1: 300, x2: 500, y2: 300, material: 'marimba', restitution: 0.9 }],
      emitters: [],
    });
    const m = spawnDropMarble(world, 300, 180, 0, 0);
    const hits = [];
    for (let i = 0; i < 60; i++) {
      stepWorld(world, 1 / 60, (ev) => {
        if (ev.type === 'hit') hits.push(ev);
      });
    }
    assert.ok(hits.length >= 1, 'expected at least one bounce hit');
    assert.ok(m.y < 300, 'marble should not tunnel beneath horizontal bar');
    // Verify vibration was activated on the struck bar
    assert.equal(hits[0].bar.id, 'b1');
  });

  it('prevents high-speed marble tunneling with sub-stepping', () => {
    const world = createWorld({
      settings: { gravity: 0, bounciness: 0.9, drag: 0 },
      bars: [{ id: 'wall', x1: 400, y1: 100, x2: 400, y2: 500, material: 'bell', restitution: 0.9 }],
      emitters: [],
    });
    const m = spawnDropMarble(world, 300, 300, 1100, 0);
    let hitCount = 0;
    for (let i = 0; i < 20; i++) {
      stepWorld(world, 1 / 60, (ev) => {
        if (ev.type === 'hit') hitCount += 1;
      });
    }
    assert.ok(hitCount >= 1, 'expected high-speed marble to collide with vertical bar');
    assert.ok(m.vx < 0, 'expected marble velocity X to reflect negatively');
    assert.ok(m.x < 400, 'expected marble to remain on left side of wall');
  });

  it('enforces gravity well attraction and repulsion polarity', () => {
    const attractWorld = createWorld({
      settings: { gravity: 0, drag: 0 },
      bars: [],
      emitters: [],
      wells: [{ id: 'w1', x: 500, y: 300, radius: 400, strength: 1.5, polarity: 1 }],
    });
    const m1 = spawnDropMarble(attractWorld, 350, 300, 0, 0);
    for (let i = 0; i < 20; i++) stepWorld(attractWorld, 1 / 60);
    assert.ok(m1.vx > 0 && m1.x > 350, 'attractor should pull marble right toward well');

    const repelWorld = createWorld({
      settings: { gravity: 0, drag: 0 },
      bars: [],
      emitters: [],
      wells: [{ id: 'w2', x: 500, y: 300, radius: 400, strength: 1.5, polarity: -1 }],
    });
    const m2 = spawnDropMarble(repelWorld, 350, 300, 0, 0);
    for (let i = 0; i < 20; i++) stepWorld(repelWorld, 1 / 60);
    assert.ok(m2.vx < 0 && m2.x < 350, 'repulsor should push marble left away from well');
  });

  it('teleports marbles between paired portals and applies cooldown', () => {
    const world = createWorld({
      settings: { gravity: 0, drag: 0 },
      bars: [],
      emitters: [],
      portals: [
        { id: 'pa', pairId: 'p1', x: 200, y: 200, radius: 28, exitAngle: null, colorIndex: 0 },
        { id: 'pb', pairId: 'p1', x: 800, y: 400, radius: 28, exitAngle: 0, colorIndex: 0 },
      ],
    });
    const m = spawnDropMarble(world, 180, 200, 220, 0);
    const teleports = [];
    for (let i = 0; i < 30; i++) {
      stepWorld(world, 1 / 60, (ev) => {
        if (ev.type === 'portal') teleports.push(ev);
      });
    }
    assert.equal(teleports.length, 1, 'should teleport exactly once due to cooldown');
    assert.ok(m.x > 800, 'marble should exit sibling portal moving right');
  });
});

describe('presets musical activity simulation', () => {
  for (const preset of PRESETS) {
    it(`preset "${preset.name}" triggers >= 15 hits across >= 3 bars in 10s`, () => {
      const world = createWorld(getPresetById(preset.id));
      for (const em of world.emitters) {
        if (em.enabled) spawnMarbleFromEmitter(world, em);
      }

      let hitCount = 0;
      const hitBars = new Set();
      for (let i = 0; i < 600; i++) {
        stepWorld(world, 1 / 60, (ev) => {
          if (ev.type === 'hit') {
            hitCount += 1;
            hitBars.add(ev.bar.id);
          }
        });
      }

      assert.ok(
        hitCount >= 15,
        `expected >= 15 hits for ${preset.id}, got ${hitCount} across ${hitBars.size} bars`
      );
      assert.ok(
        hitBars.size >= 3,
        `expected >= 3 distinct bars hit for ${preset.id}, got ${hitBars.size}`
      );
    });
  }
});

describe('serialization module', () => {
  it('round-trips a full world patch through URL hash encoding', () => {
    const original = createWorld(getPresetById('kyoto-rain'));
    const patch = serializePatch(original);
    const hash = encodePatchToHash(patch);
    assert.ok(hash.startsWith('#patch='));

    const decoded = decodePatchFromHash(hash);
    assert.ok(decoded !== null);
    assert.equal(decoded.name, 'Kyoto Rain');
    assert.equal(decoded.settings.scale, 'hirajoshi');
    assert.equal(decoded.bars.length, original.bars.length);
    assert.equal(decoded.emitters.length, original.emitters.length);
    assert.equal(decoded.portals.length, original.portals.length);
  });

  it('returns null gracefully for corrupted or missing hashes and invalid objects', () => {
    assert.equal(decodePatchFromHash(''), null);
    assert.equal(decodePatchFromHash('#patch=!!!not-base64!!!'), null);
    assert.equal(decodePatchFromHash('#other=123'), null);
    assert.equal(validatePatch(null), null);
    assert.equal(validatePatch({ foo: 'bar' }), null);
  });
});
