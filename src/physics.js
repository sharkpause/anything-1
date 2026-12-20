import { clamp, MATERIALS } from './music.js';

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 760;
export const BAR_HALF_THICKNESS = 5;
export const MARBLE_RADIUS = 8.5;
export const MAX_MARBLES = 64;

const SUBSTEPS = 4;
const GRAVITY_PX_SCALE = 520;
const MAX_SPEED = 1150;
const BAR_HIT_COOLDOWN = 0.065;
const PORTAL_COOLDOWN = 0.30;
const MAX_MARBLE_AGE = 28;
const IDLE_SPEED_THRESHOLD = 12;
const IDLE_TIME_LIMIT = 2.5;
const WELL_FORCE_CONSTANT = 14000000;
const WELL_SOFTENING_SQ = 65 * 65;
const WELL_MAX_ACCEL = 950;
const TRAIL_MAX_POINTS = 18;

export function closestPointOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { x: x1, y: y1, t: 0 };
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return { x: x1 + dx * t, y: y1 + dy * t, t };
}

export function distanceToSegment(px, py, x1, y1, x2, y2) {
  const cp = closestPointOnSegment(px, py, x1, y1, x2, y2);
  return Math.hypot(px - cp.x, py - cp.y);
}

export function barLength(bar) {
  return Math.hypot(bar.x2 - bar.x1, bar.y2 - bar.y1);
}

let uidCounter = 1;
export function nextId(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function createWorld(patch = {}) {
  const s = patch.settings || {};
  return {
    name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim() : 'Untitled Sculpture',
    settings: {
      scale: s.scale || 'pentatonic_major',
      root: Number.isFinite(s.root) ? s.root : 0,
      octaveOffset: Number.isFinite(s.octaveOffset) ? s.octaveOffset : 0,
      bpm: Number.isFinite(s.bpm) ? clamp(s.bpm, 40, 220) : 96,
      gravity: Number.isFinite(s.gravity) ? clamp(s.gravity, -1.5, 2.0) : 0.9,
      bounciness: Number.isFinite(s.bounciness) ? clamp(s.bounciness, 0.3, 1.35) : 0.95,
      drag: Number.isFinite(s.drag) ? clamp(s.drag, 0, 0.08) : 0.002,
      reverb: Number.isFinite(s.reverb) ? clamp(s.reverb, 0, 1) : 0.32,
      delay: Number.isFinite(s.delay) ? clamp(s.delay, 0, 1) : 0.22,
      volume: Number.isFinite(s.volume) ? clamp(s.volume, 0, 1) : 0.78,
    },
    bars: (patch.bars || []).map((b) => ({
      id: b.id || nextId('bar'),
      x1: Number(b.x1),
      y1: Number(b.y1),
      x2: Number(b.x2),
      y2: Number(b.y2),
      material: MATERIALS[b.material] ? b.material : 'marimba',
      restitution: Number.isFinite(b.restitution)
        ? clamp(b.restitution, 0.2, 1.35)
        : (MATERIALS[b.material] || MATERIALS.marimba).restitution,
      vibAmp: 0,
      vibPhase: 0,
      glow: 0,
      lastNote: '',
      lastNoteTimer: 0,
    })),
    emitters: (patch.emitters || []).map((e) => ({
      id: e.id || nextId('em'),
      x: Number(e.x),
      y: Number(e.y),
      angle: Number.isFinite(e.angle) ? e.angle : Math.PI / 2,
      speed: Number.isFinite(e.speed) ? clamp(e.speed, 0, 650) : 110,
      intervalBeats: Number.isFinite(e.intervalBeats) ? clamp(e.intervalBeats, 0.25, 16) : 2,
      phase: Number.isFinite(e.phase) ? e.phase : 0,
      pulse: 0,
      enabled: e.enabled !== false,
    })),
    wells: (patch.wells || []).map((w) => ({
      id: w.id || nextId('well'),
      x: Number(w.x),
      y: Number(w.y),
      radius: Number.isFinite(w.radius) ? clamp(w.radius, 60, 680) : 280,
      strength: Number.isFinite(w.strength) ? clamp(w.strength, 0.1, 3.0) : 1.0,
      polarity: w.polarity === -1 ? -1 : 1,
      pulse: 0,
    })),
    portals: (patch.portals || []).map((p) => ({
      id: p.id || nextId('prt'),
      pairId: p.pairId || 'p1',
      x: Number(p.x),
      y: Number(p.y),
      radius: Number.isFinite(p.radius) ? clamp(p.radius, 18, 48) : 26,
      exitAngle: Number.isFinite(p.exitAngle) ? p.exitAngle : null,
      colorIndex: Number.isFinite(p.colorIndex) ? Math.abs(Math.floor(p.colorIndex)) : 0,
      pulse: 0,
    })),
    marbles: [],
    time: 0,
  };
}

export function spawnMarbleFromEmitter(world, emitter) {
  if (world.marbles.length >= MAX_MARBLES) {
    world.marbles.shift();
  }
  const speed = emitter.speed;
  const vx = Math.cos(emitter.angle) * speed;
  const vy = Math.sin(emitter.angle) * speed;
  const spawnX = emitter.x + Math.cos(emitter.angle) * 18;
  const spawnY = emitter.y + Math.sin(emitter.angle) * 18;

  const marble = {
    id: nextId('m'),
    x: spawnX,
    y: spawnY,
    vx,
    vy,
    radius: MARBLE_RADIUS,
    age: 0,
    idleTime: 0,
    portalCooldown: 0,
    barCooldowns: new Map(),
    trail: [{ x: spawnX, y: spawnY }],
    trailTick: 0,
    hueTag: 0,
  };
  world.marbles.push(marble);
  emitter.pulse = 1;
  return marble;
}

export function spawnDropMarble(world, x, y, vx = 0, vy = 0) {
  if (world.marbles.length >= MAX_MARBLES) {
    world.marbles.shift();
  }
  const marble = {
    id: nextId('m'),
    x,
    y,
    vx,
    vy,
    radius: MARBLE_RADIUS,
    age: 0,
    idleTime: 0,
    portalCooldown: 0,
    barCooldowns: new Map(),
    trail: [{ x, y }],
    trailTick: 0,
    hueTag: 1,
  };
  world.marbles.push(marble);
  return marble;
}

function findSiblingPortal(world, portal) {
  for (let i = 0; i < world.portals.length; i++) {
    const other = world.portals[i];
    if (other.id !== portal.id && other.pairId === portal.pairId) {
      return other;
    }
  }
  return null;
}

export function stepWorld(world, dt, onEvent) {
  const frameDt = clamp(dt, 0, 0.05);
  if (frameDt <= 0) return;

  world.time += frameDt;
  const beatSec = 60 / clamp(world.settings.bpm, 40, 220);

  // Update emitters
  for (let i = 0; i < world.emitters.length; i++) {
    const em = world.emitters[i];
    em.pulse = Math.max(0, em.pulse - frameDt * 3.0);
    if (!em.enabled) continue;
    const intervalSec = beatSec * Math.max(0.25, em.intervalBeats);
    em.phase += frameDt;
    if (em.phase >= intervalSec) {
      em.phase -= intervalSec;
      const marble = spawnMarbleFromEmitter(world, em);
      if (onEvent) onEvent({ type: 'spawn', emitter: em, marble });
    }
  }

  // Update bar vibrations & note badge decay
  for (let i = 0; i < world.bars.length; i++) {
    const b = world.bars[i];
    if (b.vibAmp > 0.05) {
      b.vibAmp *= Math.exp(-7.5 * frameDt);
      b.vibPhase += frameDt * 42;
    } else {
      b.vibAmp = 0;
    }
    b.glow = Math.max(0, b.glow - frameDt * 2.4);
    b.lastNoteTimer = Math.max(0, b.lastNoteTimer - frameDt);
  }

  // Update well & portal visual pulses
  for (let i = 0; i < world.wells.length; i++) {
    world.wells[i].pulse = Math.max(0, world.wells[i].pulse - frameDt * 2.2);
  }
  for (let i = 0; i < world.portals.length; i++) {
    world.portals[i].pulse = Math.max(0, world.portals[i].pulse - frameDt * 2.5);
  }

  // Sub-stepped physics integration
  const subDt = frameDt / SUBSTEPS;
  const gravAccel = world.settings.gravity * GRAVITY_PX_SCALE;
  const dragFactor = Math.exp(-world.settings.drag * 60 * subDt);
  const hitDistBase = BAR_HALF_THICKNESS + MARBLE_RADIUS;

  for (let s = 0; s < SUBSTEPS; s++) {
    for (let mIdx = 0; mIdx < world.marbles.length; mIdx++) {
      const m = world.marbles[mIdx];

      // Tick per-bar cooldowns
      if (m.barCooldowns.size > 0) {
        for (const [barId, cd] of m.barCooldowns.entries()) {
          const nextCd = cd - subDt;
          if (nextCd <= 0) m.barCooldowns.delete(barId);
          else m.barCooldowns.set(barId, nextCd);
        }
      }
      if (m.portalCooldown > 0) {
        m.portalCooldown = Math.max(0, m.portalCooldown - subDt);
      }

      // Gravity
      let ax = 0;
      let ay = gravAccel;

      // Gravity wells (attract / repel)
      for (let wIdx = 0; wIdx < world.wells.length; wIdx++) {
        const w = world.wells[wIdx];
        const dx = w.x - m.x;
        const dy = w.y - m.y;
        const distSq = dx * dx + dy * dy;
        const maxR = w.radius;
        if (distSq < maxR * maxR && distSq > 1) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - Math.pow(dist / maxR, 3);
          const accelMag = Math.min(
            WELL_MAX_ACCEL,
            ((w.strength * WELL_FORCE_CONSTANT) / (distSq + WELL_SOFTENING_SQ)) * Math.max(0, falloff)
          );
          const dir = w.polarity >= 0 ? 1 : -1;
          ax += (dx / dist) * accelMag * dir;
          ay += (dy / dist) * accelMag * dir;
        }
      }

      m.vx = (m.vx + ax * subDt) * dragFactor;
      m.vy = (m.vy + ay * subDt) * dragFactor;

      // Clamp maximum velocity
      const speedSq = m.vx * m.vx + m.vy * m.vy;
      if (speedSq > MAX_SPEED * MAX_SPEED) {
        const scale = MAX_SPEED / Math.sqrt(speedSq);
        m.vx *= scale;
        m.vy *= scale;
      }

      m.x += m.vx * subDt;
      m.y += m.vy * subDt;

      // Bar capsule-segment collisions
      const hitDist = BAR_HALF_THICKNESS + m.radius;
      const hitDistSq = hitDist * hitDist;
      for (let bIdx = 0; bIdx < world.bars.length; bIdx++) {
        const bar = world.bars[bIdx];
        const cp = closestPointOnSegment(m.x, m.y, bar.x1, bar.y1, bar.x2, bar.y2);
        const dx = m.x - cp.x;
        const dy = m.y - cp.y;
        const dSq = dx * dx + dy * dy;

        if (dSq < hitDistSq) {
          let nx = 0;
          let ny = -1;
          let d = Math.sqrt(dSq);
          if (d > 1e-5) {
            nx = dx / d;
            ny = dy / d;
          } else {
            // Marble centered directly on segment — pick perpendicular normal opposing velocity
            const bx = bar.x2 - bar.x1;
            const by = bar.y2 - bar.y1;
            const blen = Math.hypot(bx, by) || 1;
            nx = -by / blen;
            ny = bx / blen;
            if (m.vx * nx + m.vy * ny > 0) {
              nx = -nx;
              ny = -ny;
            }
            d = 0;
          }

          // Separate marble cleanly out of capsule
          const overlap = hitDist - d + 0.2;
          m.x += nx * overlap;
          m.y += ny * overlap;

          const vn = m.vx * nx + m.vy * ny;
          if (vn < 0) {
            const impactSpeed = -vn;
            const restitution = clamp(bar.restitution * world.settings.bounciness, 0.25, 1.25);
            m.vx -= (1 + restitution) * vn * nx;
            m.vy -= (1 + restitution) * vn * ny;

            // Clamp speed post-bounce as well
            const postSq = m.vx * m.vx + m.vy * m.vy;
            if (postSq > MAX_SPEED * MAX_SPEED) {
              const scale = MAX_SPEED / Math.sqrt(postSq);
              m.vx *= scale;
              m.vy *= scale;
            }

            if (impactSpeed > 28 && !m.barCooldowns.has(bar.id)) {
              m.barCooldowns.set(bar.id, BAR_HIT_COOLDOWN);
              bar.vibAmp = clamp(impactSpeed * 0.032, 2.5, 16);
              bar.vibPhase = 0;
              bar.glow = 1;
              if (onEvent) {
                onEvent({
                  type: 'hit',
                  bar,
                  marble: m,
                  impactSpeed,
                  hitX: cp.x,
                  hitY: cp.y,
                });
              }
            }
          }
        }
      }

      // Portal teleportation
      if (m.portalCooldown <= 0 && world.portals.length >= 2) {
        for (let pIdx = 0; pIdx < world.portals.length; pIdx++) {
          const p = world.portals[pIdx];
          const dx = m.x - p.x;
          const dy = m.y - p.y;
          if (dx * dx + dy * dy <= p.radius * p.radius) {
            const sibling = findSiblingPortal(world, p);
            if (sibling) {
              const speed = Math.hypot(m.vx, m.vy);
              const targetAngle = sibling.exitAngle !== null
                ? sibling.exitAngle
                : Math.atan2(m.vy, m.vx);
              const exitOffset = sibling.radius * 0.45;
              m.x = sibling.x + Math.cos(targetAngle) * exitOffset;
              m.y = sibling.y + Math.sin(targetAngle) * exitOffset;
              m.vx = Math.cos(targetAngle) * speed;
              m.vy = Math.sin(targetAngle) * speed;
              m.portalCooldown = PORTAL_COOLDOWN;
              // Reset trail so teleport doesn't draw a streak across the whole stage
              m.trail = [{ x: m.x, y: m.y }];
              p.pulse = 1;
              sibling.pulse = 1;
              if (onEvent) {
                onEvent({ type: 'portal', from: p, to: sibling, marble: m });
              }
              break;
            }
          }
        }
      }
    }
  }

  // Update marble age, idle timer, trails, and prune escaped/old/stalled marbles
  const kept = [];
  for (let i = 0; i < world.marbles.length; i++) {
    const m = world.marbles[i];
    m.age += frameDt;
    const speed = Math.hypot(m.vx, m.vy);
    if (speed < IDLE_SPEED_THRESHOLD) {
      m.idleTime += frameDt;
    } else {
      m.idleTime = 0;
    }

    m.trailTick += frameDt;
    if (m.trailTick >= 0.016) {
      m.trailTick = 0;
      m.trail.push({ x: m.x, y: m.y });
      if (m.trail.length > TRAIL_MAX_POINTS) {
        m.trail.shift();
      }
    }

    const outOfBounds =
      m.x < -140 || m.x > WORLD_WIDTH + 140 || m.y < -140 || m.y > WORLD_HEIGHT + 140;
    if (!outOfBounds && m.age < MAX_MARBLE_AGE && m.idleTime < IDLE_TIME_LIMIT) {
      kept.push(m);
    }
  }
  world.marbles = kept;

  // Exported sanity ref keeps linter/unused check happy
  void hitDistBase;
}
