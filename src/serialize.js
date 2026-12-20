import { SCALES, MATERIALS, clamp } from './music.js';

export function serializePatch(world) {
  return {
    v: 1,
    name: world.name || 'Untitled Sculpture',
    settings: {
      scale: SCALES[world.settings.scale] ? world.settings.scale : 'pentatonic_major',
      root: Math.round(world.settings.root) % 12,
      octaveOffset: clamp(Math.round(world.settings.octaveOffset || 0), -2, 2),
      bpm: Math.round(clamp(world.settings.bpm, 40, 220)),
      gravity: Number(clamp(world.settings.gravity, -1.5, 2.0).toFixed(2)),
      bounciness: Number(clamp(world.settings.bounciness, 0.3, 1.35).toFixed(2)),
      drag: Number(clamp(world.settings.drag || 0.002, 0, 0.08).toFixed(4)),
      reverb: Number(clamp(world.settings.reverb, 0, 1).toFixed(2)),
      delay: Number(clamp(world.settings.delay, 0, 1).toFixed(2)),
      volume: Number(clamp(world.settings.volume, 0, 1).toFixed(2)),
    },
    bars: (world.bars || []).map((b) => ({
      id: String(b.id),
      x1: Math.round(b.x1 * 10) / 10,
      y1: Math.round(b.y1 * 10) / 10,
      x2: Math.round(b.x2 * 10) / 10,
      y2: Math.round(b.y2 * 10) / 10,
      material: MATERIALS[b.material] ? b.material : 'marimba',
      restitution: Number(clamp(b.restitution, 0.2, 1.35).toFixed(2)),
    })),
    emitters: (world.emitters || []).map((e) => ({
      id: String(e.id),
      x: Math.round(e.x * 10) / 10,
      y: Math.round(e.y * 10) / 10,
      angle: Number(e.angle.toFixed(3)),
      speed: Math.round(clamp(e.speed, 0, 650)),
      intervalBeats: Number(clamp(e.intervalBeats, 0.25, 16).toFixed(2)),
      phase: Number((e.phase || 0).toFixed(2)),
      enabled: e.enabled !== false,
    })),
    wells: (world.wells || []).map((w) => ({
      id: String(w.id),
      x: Math.round(w.x * 10) / 10,
      y: Math.round(w.y * 10) / 10,
      radius: Math.round(clamp(w.radius, 60, 680)),
      strength: Number(clamp(w.strength, 0.1, 3.0).toFixed(2)),
      polarity: w.polarity === -1 ? -1 : 1,
    })),
    portals: (world.portals || []).map((p) => ({
      id: String(p.id),
      pairId: String(p.pairId || 'p1'),
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      radius: Math.round(clamp(p.radius, 18, 48)),
      exitAngle: Number.isFinite(p.exitAngle) ? Number(p.exitAngle.toFixed(3)) : null,
      colorIndex: Math.abs(Math.floor(p.colorIndex || 0)),
    })),
  };
}

export function validatePatch(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (!Array.isArray(obj.bars) || !Array.isArray(obj.emitters)) return null;

  const s = obj.settings && typeof obj.settings === 'object' ? obj.settings : {};
  const num = (v, fallback, min, max) =>
    Number.isFinite(Number(v)) ? clamp(Number(v), min, max) : fallback;

  const bars = obj.bars
    .filter((b) => b && typeof b === 'object' && [b.x1, b.y1, b.x2, b.y2].every((v) => Number.isFinite(Number(v))))
    .slice(0, 120)
    .map((b, i) => ({
      id: typeof b.id === 'string' && b.id ? b.id : `bar_${i}`,
      x1: num(b.x1, 100, -100, 1300),
      y1: num(b.y1, 100, -100, 860),
      x2: num(b.x2, 240, -100, 1300),
      y2: num(b.y2, 100, -100, 860),
      material: MATERIALS[b.material] ? b.material : 'marimba',
      restitution: num(b.restitution, (MATERIALS[b.material] || MATERIALS.marimba).restitution, 0.2, 1.35),
    }));

  const emitters = obj.emitters
    .filter((e) => e && typeof e === 'object' && [e.x, e.y].every((v) => Number.isFinite(Number(v))))
    .slice(0, 24)
    .map((e, i) => ({
      id: typeof e.id === 'string' && e.id ? e.id : `em_${i}`,
      x: num(e.x, 600, -50, 1250),
      y: num(e.y, 100, -50, 810),
      angle: num(e.angle, Math.PI / 2, -Math.PI * 4, Math.PI * 4),
      speed: num(e.speed, 110, 0, 650),
      intervalBeats: num(e.intervalBeats, 2, 0.25, 16),
      phase: num(e.phase, 0, 0, 64),
      enabled: e.enabled !== false,
    }));

  const wells = (Array.isArray(obj.wells) ? obj.wells : [])
    .filter((w) => w && typeof w === 'object' && [w.x, w.y].every((v) => Number.isFinite(Number(v))))
    .slice(0, 16)
    .map((w, i) => ({
      id: typeof w.id === 'string' && w.id ? w.id : `well_${i}`,
      x: num(w.x, 600, -50, 1250),
      y: num(w.y, 380, -50, 810),
      radius: num(w.radius, 280, 60, 680),
      strength: num(w.strength, 1.0, 0.1, 3.0),
      polarity: Number(w.polarity) === -1 ? -1 : 1,
    }));

  const portals = (Array.isArray(obj.portals) ? obj.portals : [])
    .filter((p) => p && typeof p === 'object' && [p.x, p.y].every((v) => Number.isFinite(Number(v))))
    .slice(0, 24)
    .map((p, i) => ({
      id: typeof p.id === 'string' && p.id ? p.id : `prt_${i}`,
      pairId: typeof p.pairId === 'string' && p.pairId ? p.pairId : `p${Math.floor(i / 2)}`,
      x: num(p.x, 600, -50, 1250),
      y: num(p.y, 380, -50, 810),
      radius: num(p.radius, 26, 18, 48),
      exitAngle: p.exitAngle === null || p.exitAngle === undefined ? null : num(p.exitAngle, 0, -Math.PI * 4, Math.PI * 4),
      colorIndex: Math.abs(Math.floor(Number(p.colorIndex) || 0)),
    }));

  return {
    v: 1,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 64) : 'Shared Sculpture',
    settings: {
      scale: SCALES[s.scale] ? s.scale : 'pentatonic_major',
      root: ((Math.round(num(s.root, 0, -12, 24)) % 12) + 12) % 12,
      octaveOffset: Math.round(num(s.octaveOffset, 0, -2, 2)),
      bpm: num(s.bpm, 96, 40, 220),
      gravity: num(s.gravity, 0.9, -1.5, 2.0),
      bounciness: num(s.bounciness, 0.95, 0.3, 1.35),
      drag: num(s.drag, 0.002, 0, 0.08),
      reverb: num(s.reverb, 0.32, 0, 1),
      delay: num(s.delay, 0.22, 0, 1),
      volume: num(s.volume, 0.78, 0, 1),
    },
    bars,
    emitters,
    wells,
    portals,
  };
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodePatchToHash(patch) {
  const json = JSON.stringify(patch);
  const bytes = new TextEncoder().encode(json);
  return `#patch=${bytesToBase64Url(bytes)}`;
}

export function decodePatchFromHash(hash) {
  if (typeof hash !== 'string' || !hash) return null;
  const match = hash.match(/patch=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  try {
    const bytes = base64UrlToBytes(match[1]);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return validatePatch(parsed);
  } catch {
    return null;
  }
}
