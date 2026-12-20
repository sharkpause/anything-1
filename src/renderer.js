import { WORLD_WIDTH, WORLD_HEIGHT, BAR_HALF_THICKNESS, barLength } from './physics.js';
import { MATERIALS, lengthToNote } from './music.js';

const THEMES = {
  light: {
    bg: '#F5F1E8',
    bgEdge: '#EBE5D8',
    ink: '#1D1B18',
    inkSoft: 'rgba(29, 27, 24, 0.56)',
    inkFaint: 'rgba(29, 27, 24, 0.14)',
    frameMark: 'rgba(29, 27, 24, 0.24)',
    shadow: 'rgba(29, 27, 24, 0.14)',
    badgeBg: '#FAF7F1',
    badgeBorder: 'rgba(29, 27, 24, 0.18)',
    marbleFill: '#1D1B18',
    marbleHighlight: 'rgba(255, 250, 240, 0.62)',
    marbleAlt: '#B85A3A',
    trail: 'rgba(29, 27, 24, 0.22)',
    wellAttract: '#3B5875',
    wellRepel: '#B85A3A',
    emitterBody: '#FAF7F1',
    emitterRing: '#9E782B',
    emitterArc: '#B85A3A',
    selectColor: '#1D1B18',
    grainColor: 'rgba(29, 27, 24, 0.022)',
    grainLight: 'rgba(255, 255, 255, 0.22)',
    materials: {
      marimba: '#B85A3A',
      bell: '#B48932',
      glass: '#4B8B88',
      sub: '#3B5875',
      perc: '#7B5C47',
    },
    portals: ['#2E7379', '#A84E43', '#967028', '#4E6B4F'],
    barFlash: '#FFFDF8',
  },
  dark: {
    bg: '#1F1D1A',
    bgEdge: '#171512',
    ink: '#EFECE6',
    inkSoft: 'rgba(239, 236, 230, 0.58)',
    inkFaint: 'rgba(239, 236, 230, 0.14)',
    frameMark: 'rgba(239, 236, 230, 0.24)',
    shadow: 'rgba(0, 0, 0, 0.42)',
    badgeBg: '#2B2824',
    badgeBorder: 'rgba(239, 236, 230, 0.2)',
    marbleFill: '#EFECE6',
    marbleHighlight: 'rgba(255, 255, 255, 0.85)',
    marbleAlt: '#D97B59',
    trail: 'rgba(239, 236, 230, 0.22)',
    wellAttract: '#6E95BA',
    wellRepel: '#D97B59',
    emitterBody: '#2B2824',
    emitterRing: '#D4A94C',
    emitterArc: '#D97B59',
    selectColor: '#EFECE6',
    grainColor: 'rgba(0, 0, 0, 0.09)',
    grainLight: 'rgba(255, 248, 236, 0.025)',
    materials: {
      marimba: '#D47250',
      bell: '#D4A94C',
      glass: '#6BAEA9',
      sub: '#678CB0',
      perc: '#B08B6F',
    },
    portals: ['#62AEB4', '#D67468', '#D4A94C', '#86AD87'],
    barFlash: '#FFF8EB',
  },
};

export function getMaterialColor(material, themeName = 'light') {
  const palette = THEMES[themeName] || THEMES.light;
  return palette.materials[material] || palette.materials.marimba;
}

export class StageRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.themeName = 'light';
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;

    this.grainPatterns = {};
    this.ripples = [];
    this.particles = [];
  }

  setTheme(name) {
    this.themeName = name === 'dark' ? 'dark' : 'light';
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }

    const padX = w < 600 ? 12 : 28;
    const padY = w < 600 ? 12 : 20;
    const sx = (w - padX * 2) / WORLD_WIDTH;
    const sy = (h - padY * 2) / WORLD_HEIGHT;
    this.scale = Math.max(0.18, Math.min(sx, sy));
    this.offsetX = (w - WORLD_WIDTH * this.scale) / 2;
    this.offsetY = (h - WORLD_HEIGHT * this.scale) / 2;
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.offsetX) / this.scale,
      y: (sy - this.offsetY) / this.scale,
    };
  }

  _getGrainPattern(ctx, themeName) {
    if (this.grainPatterns[themeName]) return this.grainPatterns[themeName];
    const theme = THEMES[themeName] || THEMES.light;
    const off = document.createElement('canvas');
    off.width = 128;
    off.height = 128;
    const octx = off.getContext('2d');
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      const r = Math.random() < 0.7 ? 1 : 1.5;
      octx.fillStyle = Math.random() < 0.5 ? theme.grainColor : theme.grainLight;
      octx.fillRect(x, y, r, r);
    }
    const pattern = ctx.createPattern(off, 'repeat');
    this.grainPatterns[themeName] = pattern;
    return pattern;
  }

  spawnHitFx(x, y, material, strength = 0.7) {
    const color = getMaterialColor(material, this.themeName);
    if (this.ripples.length < 40) {
      this.ripples.push({
        x,
        y,
        r: 8,
        maxR: 34 + strength * 44,
        alpha: 0.72,
        color,
      });
    }
    const count = Math.min(7, 3 + Math.floor(strength * 4));
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 90) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 135 * strength;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.28 + Math.random() * 0.24,
        maxLife: 0.52,
        r: 1.8 + Math.random() * 2.0,
        color,
      });
    }
  }

  spawnPortalFx(x, y, colorIndex = 0) {
    const theme = THEMES[this.themeName] || THEMES.light;
    const color = theme.portals[colorIndex % theme.portals.length];
    if (this.ripples.length < 40) {
      this.ripples.push({
        x,
        y,
        r: 14,
        maxR: 62,
        alpha: 0.78,
        color,
      });
    }
  }

  updateFx(dt) {
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 8.5) + dt * 16;
      rp.alpha -= dt * 1.9;
      if (rp.alpha <= 0.02 || rp.r >= rp.maxR) {
        this.ripples.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-4.5 * dt);
      pt.vy *= Math.exp(-4.5 * dt);
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  render(world, uiState = {}) {
    const ctx = this.ctx;
    const theme = THEMES[this.themeName] || THEMES.light;
    const { selection, hover, draft } = uiState;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Subtle warm paper radial vignette
    const bgGrad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.45,
      Math.min(this.width, this.height) * 0.1,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.72
    );
    bgGrad.addColorStop(0, theme.bg);
    bgGrad.addColorStop(1, theme.bgEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Procedural paper / anodized slate grain
    const grain = this._getGrainPattern(ctx, this.themeName);
    if (grain) {
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Enter canonical world transform
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    // Minimalist architectural drafting corner brackets
    this._drawFrameMarks(ctx, theme);

    // Layer 1: Gravity wells
    for (let i = 0; i < world.wells.length; i++) {
      const w = world.wells[i];
      const isSelected = selection && selection.type === 'well' && selection.id === w.id;
      const isHover = hover && hover.type === 'well' && hover.id === w.id;
      this._drawWell(ctx, w, world.time, theme, isSelected, isHover);
    }

    // Layer 2: Portal links & portals
    this._drawPortalLinks(ctx, world.portals, theme, selection, hover);
    for (let i = 0; i < world.portals.length; i++) {
      const p = world.portals[i];
      const isSelected = selection && selection.type === 'portal' && selection.id === p.id;
      const isHover = hover && hover.type === 'portal' && hover.id === p.id;
      this._drawPortal(ctx, p, world.time, theme, isSelected, isHover);
    }

    // Layer 3: Expanding impact ripples
    for (let i = 0; i < this.ripples.length; i++) {
      const rp = this.ripples[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Layer 4: Acoustic resonator bars
    for (let i = 0; i < world.bars.length; i++) {
      const bar = world.bars[i];
      const isSelected = selection && selection.type === 'bar' && selection.id === bar.id;
      const isHover = hover && hover.type === 'bar' && hover.id === bar.id;
      this._drawBar(ctx, bar, world.settings, theme, isSelected, isHover);
    }

    // Layer 5: Marble trails & marbles
    for (let i = 0; i < world.marbles.length; i++) {
      this._drawMarble(ctx, world.marbles[i], theme);
    }

    // Layer 6: Ink droplets / sparks
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife) * 0.85;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Layer 7: Emitters
    const beatSec = 60 / Math.max(40, world.settings.bpm);
    for (let i = 0; i < world.emitters.length; i++) {
      const em = world.emitters[i];
      const isSelected = selection && selection.type === 'emitter' && selection.id === em.id;
      const isHover = hover && hover.type === 'emitter' && hover.id === em.id;
      this._drawEmitter(ctx, em, beatSec, theme, isSelected, isHover);
    }

    // Layer 8: Interactive tool preview ghosts
    if (draft) {
      this._drawDraft(ctx, draft, world.settings, theme);
    }

    ctx.restore();
  }

  _drawFrameMarks(ctx, theme) {
    const m = 22;
    const len = 18;
    ctx.save();
    ctx.strokeStyle = theme.frameMark;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'square';
    ctx.beginPath();
    // Top-left
    ctx.moveTo(m, m + len);
    ctx.lineTo(m, m);
    ctx.lineTo(m + len, m);
    // Top-right
    ctx.moveTo(WORLD_WIDTH - m - len, m);
    ctx.lineTo(WORLD_WIDTH - m, m);
    ctx.lineTo(WORLD_WIDTH - m, m + len);
    // Bottom-left
    ctx.moveTo(m, WORLD_HEIGHT - m - len);
    ctx.lineTo(m, WORLD_HEIGHT - m);
    ctx.lineTo(m + len, WORLD_HEIGHT - m);
    // Bottom-right
    ctx.moveTo(WORLD_WIDTH - m - len, WORLD_HEIGHT - m);
    ctx.lineTo(WORLD_WIDTH - m, WORLD_HEIGHT - m);
    ctx.lineTo(WORLD_WIDTH - m, WORLD_HEIGHT - m - len);
    ctx.stroke();

    // Very subtle center crosshair tick
    ctx.strokeStyle = theme.inkFaint;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(WORLD_WIDTH / 2 - 8, WORLD_HEIGHT / 2);
    ctx.lineTo(WORLD_WIDTH / 2 + 8, WORLD_HEIGHT / 2);
    ctx.moveTo(WORLD_WIDTH / 2, WORLD_HEIGHT / 2 - 8);
    ctx.lineTo(WORLD_WIDTH / 2, WORLD_HEIGHT / 2 + 8);
    ctx.stroke();
    ctx.restore();
  }

  _drawWell(ctx, well, time, theme, isSelected, isHover) {
    const color = well.polarity >= 0 ? theme.wellAttract : theme.wellRepel;
    const dir = well.polarity >= 0 ? -1 : 1;

    ctx.save();
    // Soft tinted radial field
    const grad = ctx.createRadialGradient(well.x, well.y, 12, well.x, well.y, well.radius);
    grad.addColorStop(0, this._alpha(color, well.polarity >= 0 ? 0.14 : 0.16));
    grad.addColorStop(0.55, this._alpha(color, 0.04));
    grad.addColorStop(1, this._alpha(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(well.x, well.y, well.radius, 0, Math.PI * 2);
    ctx.fill();

    // Concentric breathing rings
    for (let i = 0; i < 3; i++) {
      const cycle = ((time * 0.28 * dir + i / 3) % 1 + 1) % 1;
      const r = 24 + cycle * (well.radius * 0.56);
      const a = Math.sin(cycle * Math.PI) * 0.26;
      ctx.strokeStyle = this._alpha(color, a);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(well.x, well.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer dashed boundary on hover or selection
    if (isSelected || isHover) {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = this._alpha(color, isSelected ? 0.6 : 0.35);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(well.x, well.y, well.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Center core medallion
    ctx.fillStyle = theme.badgeBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.arc(well.x, well.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Polarity glyph (+ attract / − repel)
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(well.x - 5.5, well.y);
    ctx.lineTo(well.x + 5.5, well.y);
    if (well.polarity >= 0) {
      ctx.moveTo(well.x, well.y - 5.5);
      ctx.lineTo(well.x, well.y + 5.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawPortalLinks(ctx, portals, theme, selection, hover) {
    const byPair = new Map();
    for (const p of portals) {
      if (!byPair.has(p.pairId)) byPair.set(p.pairId, []);
      byPair.get(p.pairId).push(p);
    }
    for (const [pairId, list] of byPair.entries()) {
      if (list.length < 2) continue;
      const [a, b] = list;
      const color = theme.portals[a.colorIndex % theme.portals.length];
      const active =
        (selection && selection.type === 'portal' && list.some((p) => p.id === selection.id)) ||
        (hover && hover.type === 'portal' && list.some((p) => p.id === hover.id));

      ctx.save();
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = this._alpha(color, active ? 0.55 : 0.16);
      ctx.lineWidth = active ? 1.8 : 1.1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const cx = mx - dy * 0.14;
      const cy = my + dx * 0.14;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.stroke();
      ctx.restore();
      void pairId;
    }
  }

  _drawPortal(ctx, p, time, theme, isSelected, isHover) {
    const color = theme.portals[p.colorIndex % theme.portals.length];
    const r = p.radius + p.pulse * 6;

    ctx.save();
    // Soft portal core tint
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, r);
    grad.addColorStop(0, this._alpha(color, 0.22 + p.pulse * 0.25));
    grad.addColorStop(1, this._alpha(color, 0.04));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Precision outer ring
    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? 2.8 : isHover ? 2.2 : 1.8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating inner dashed aperture
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(time * 1.15);
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = this._alpha(color, 0.72);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Exit direction indicator arrow if set
    if (p.exitAngle !== null && Number.isFinite(p.exitAngle)) {
      const ax = p.x + Math.cos(p.exitAngle) * (r + 12);
      const ay = p.y + Math.sin(p.exitAngle) * (r + 12);
      ctx.strokeStyle = this._alpha(color, 0.75);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.exitAngle) * (r - 2), p.y + Math.sin(p.exitAngle) * (r - 2));
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ax, ay, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawBar(ctx, bar, settings, theme, isSelected, isHover) {
    const dx = bar.x2 - bar.x1;
    const dy = bar.y2 - bar.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (bar.x1 + bar.x2) / 2;
    const my = (bar.y1 + bar.y2) / 2;

    const bend = bar.vibAmp * Math.sin(bar.vibPhase);
    const cx = mx + nx * bend;
    const cy = my + ny * bend;

    const color = theme.materials[bar.material] || theme.materials.marimba;
    const thickness = BAR_HALF_THICKNESS * 2 + (isHover ? 1 : 0);

    ctx.save();
    ctx.lineCap = 'round';

    // Cast shadow for physical tactile depth
    ctx.strokeStyle = theme.shadow;
    ctx.lineWidth = thickness + 1;
    ctx.beginPath();
    ctx.moveTo(bar.x1 + 1.5, bar.y1 + 4);
    ctx.quadraticCurveTo(cx + 1.5, cy + 4, bar.x2 + 1.5, bar.y2 + 4);
    ctx.stroke();

    // Base resonator stave body
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(bar.x1, bar.y1);
    ctx.quadraticCurveTo(cx, cy, bar.x2, bar.y2);
    ctx.stroke();

    // Top bevel highlight
    ctx.strokeStyle = this._alpha(theme.barFlash, 0.24 + bar.glow * 0.65);
    ctx.lineWidth = Math.max(2, thickness * 0.36);
    ctx.beginPath();
    ctx.moveTo(bar.x1 + nx * 1.4, bar.y1 + ny * 1.4);
    ctx.quadraticCurveTo(cx + nx * 1.4, cy + ny * 1.4, bar.x2 + nx * 1.4, bar.y2 + ny * 1.4);
    ctx.stroke();

    // End mounting pins (architectural brass rivets)
    for (const [ex, ey] of [[bar.x1, bar.y1], [bar.x2, bar.y2]]) {
      ctx.fillStyle = theme.badgeBg;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Selection outline & endpoint drag handles
    if (isSelected) {
      ctx.strokeStyle = theme.selectColor;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(bar.x1 - nx * 10, bar.y1 - ny * 10);
      ctx.lineTo(bar.x2 - nx * 10, bar.y2 - ny * 10);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [ex, ey] of [[bar.x1, bar.y1], [bar.x2, bar.y2]]) {
        ctx.fillStyle = theme.badgeBg;
        ctx.strokeStyle = theme.selectColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Floating note badge when struck, hovered, or selected
    if (isSelected || isHover || bar.lastNoteTimer > 0) {
      const note = lengthToNote(barLength(bar), {
        scale: settings.scale,
        root: settings.root,
        octaveOffset: settings.octaveOffset,
        material: bar.material,
      });
      const alpha = isSelected || isHover ? 1 : Math.min(1, bar.lastNoteTimer * 1.8);
      const bx = cx + nx * -20;
      const by = cy + ny * -20;
      this._drawPillLabel(ctx, bx, by, note.noteName, color, theme, alpha);
    }

    ctx.restore();
  }

  _drawEmitter(ctx, em, beatSec, theme, isSelected, isHover) {
    const r = 17;
    const intervalSec = beatSec * Math.max(0.25, em.intervalBeats);
    const progress = em.enabled ? Math.min(1, Math.max(0, em.phase / intervalSec)) : 0;

    ctx.save();
    // Pulse ring on fire
    if (em.pulse > 0.02) {
      ctx.strokeStyle = this._alpha(theme.emitterArc, em.pulse * 0.65);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(em.x, em.y, r + (1 - em.pulse) * 26, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Directional nozzle
    ctx.save();
    ctx.translate(em.x, em.y);
    ctx.rotate(em.angle);
    ctx.fillStyle = em.enabled ? theme.emitterRing : theme.inkSoft;
    ctx.beginPath();
    ctx.moveTo(10, -5.5);
    ctx.lineTo(26, -3);
    ctx.lineTo(26, 3);
    ctx.lineTo(10, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Dial shadow
    ctx.fillStyle = theme.shadow;
    ctx.beginPath();
    ctx.arc(em.x + 1, em.y + 3, r, 0, Math.PI * 2);
    ctx.fill();

    // Dial body
    ctx.fillStyle = theme.emitterBody;
    ctx.strokeStyle = isSelected ? theme.selectColor : em.enabled ? theme.emitterRing : theme.inkSoft;
    ctx.lineWidth = isSelected ? 2.6 : isHover ? 2.2 : 1.8;
    ctx.beginPath();
    ctx.arc(em.x, em.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Beat countdown progress arc
    if (em.enabled) {
      ctx.strokeStyle = theme.emitterArc;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(em.x, em.y, r - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
    }

    // Center bead
    ctx.fillStyle = em.enabled ? theme.ink : theme.inkSoft;
    ctx.beginPath();
    ctx.arc(em.x, em.y, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawMarble(ctx, m, theme) {
    ctx.save();
    // Motion ribbon trail
    if (m.trail.length > 1) {
      for (let i = 1; i < m.trail.length; i++) {
        const a = m.trail[i - 1];
        const b = m.trail[i];
        const t = i / (m.trail.length - 1);
        ctx.strokeStyle = this._alpha(m.hueTag ? theme.marbleAlt : theme.ink, t * 0.24);
        ctx.lineWidth = Math.max(1.2, t * m.radius * 1.15);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Drop shadow
    ctx.fillStyle = theme.shadow;
    ctx.beginPath();
    ctx.arc(m.x + 1.5, m.y + 3.5, m.radius, 0, Math.PI * 2);
    ctx.fill();

    // Marble sphere
    ctx.fillStyle = m.hueTag ? theme.marbleAlt : theme.marbleFill;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();

    // Specular catchlight
    ctx.fillStyle = theme.marbleHighlight;
    ctx.beginPath();
    ctx.arc(m.x - m.radius * 0.32, m.y - m.radius * 0.32, m.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawDraft(ctx, draft, settings, theme) {
    ctx.save();
    if (draft.type === 'bar') {
      const color = theme.materials[draft.material] || theme.materials.marimba;
      const len = Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1);
      ctx.strokeStyle = this._alpha(color, 0.72);
      ctx.lineWidth = BAR_HALF_THICKNESS * 2;
      ctx.lineCap = 'round';
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(draft.x1, draft.y1);
      ctx.lineTo(draft.x2, draft.y2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [ex, ey] of [[draft.x1, draft.y1], [draft.x2, draft.y2]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (len >= 24) {
        const note = lengthToNote(len, {
          scale: settings.scale,
          root: settings.root,
          octaveOffset: settings.octaveOffset,
          material: draft.material,
        });
        const matLabel = (MATERIALS[draft.material] || MATERIALS.marimba).label;
        this._drawPillLabel(
          ctx,
          (draft.x1 + draft.x2) / 2,
          (draft.y1 + draft.y2) / 2 - 24,
          `${note.noteName} · ${matLabel}`,
          color,
          theme,
          1
        );
      }
    } else if (draft.type === 'emitter') {
      const dx = draft.x2 - draft.x1;
      const dy = draft.y2 - draft.y1;
      const dist = Math.hypot(dx, dy);
      const angle = dist > 10 ? Math.atan2(dy, dx) : Math.PI / 2;
      const speed = dist > 10 ? Math.min(560, Math.round(dist * 2.2)) : 110;

      ctx.strokeStyle = theme.emitterArc;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(draft.x1, draft.y1);
      ctx.lineTo(draft.x1 + Math.cos(angle) * Math.max(40, dist), draft.y1 + Math.sin(angle) * Math.max(40, dist));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = theme.emitterBody;
      ctx.strokeStyle = theme.emitterRing;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(draft.x1, draft.y1, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      this._drawPillLabel(ctx, draft.x1, draft.y1 - 30, `Emitter · ${speed}`, theme.emitterRing, theme, 1);
    } else if (draft.type === 'portal_pending') {
      const color = theme.portals[draft.colorIndex % theme.portals.length];
      ctx.strokeStyle = this._alpha(color, 0.72);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(draft.x1, draft.y1);
      ctx.lineTo(draft.x2, draft.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(draft.x2, draft.y2, 24, 0, Math.PI * 2);
      ctx.stroke();
      this._drawPillLabel(ctx, draft.x2, draft.y2 - 36, 'Place Portal B', color, theme, 1);
    }
    ctx.restore();
  }

  _drawPillLabel(ctx, x, y, text, accentColor, theme, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '600 12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
    const metrics = ctx.measureText(text);
    const padX = 8;
    const h = 22;
    const w = metrics.width + padX * 2;
    const rx = x - w / 2;
    const ry = y - h / 2;

    ctx.fillStyle = theme.badgeBg;
    ctx.strokeStyle = this._alpha(accentColor, 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(rx, ry, w, h, 11);
    } else {
      ctx.rect(rx, ry, w, h);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _alpha(hex, a) {
    if (!hex || hex[0] !== '#') return hex;
    const clean = hex.slice(1);
    const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a))})`;
  }
}
