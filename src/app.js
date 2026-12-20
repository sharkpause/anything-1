import {
  SCALES,
  SCALE_LABELS,
  NOTE_NAMES,
  MATERIALS,
  MATERIAL_LIST,
  MIN_BAR_LENGTH,
  clamp,
  lengthToNote,
} from './music.js';
import { AudioEngine } from './audio.js';
import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  createWorld,
  stepWorld,
  spawnMarbleFromEmitter,
  spawnDropMarble,
  distanceToSegment,
  barLength,
  nextId,
} from './physics.js';
import { PRESETS, getPresetById } from './presets.js';
import {
  serializePatch,
  encodePatchToHash,
  decodePatchFromHash,
  validatePatch,
} from './serialize.js';
import { StageRenderer, getMaterialColor } from './renderer.js';

const MAX_UNDO = 40;

const $ = (id) => document.getElementById(id);

class ChimeworksApp {
  constructor() {
    this.canvas = $('stage-canvas');
    this.renderer = new StageRenderer(this.canvas);
    this.audio = new AudioEngine();

    this.theme = this._loadThemePreference();
    this.renderer.setTheme(this.theme);
    document.documentElement.dataset.theme = this.theme;

    const initialPatch = decodePatchFromHash(window.location.hash) || getPresetById('kyoto-rain');
    this.world = createWorld(initialPatch);
    this.activePresetId = decodePatchFromHash(window.location.hash) ? 'custom' : 'kyoto-rain';

    this.running = true;
    this.tool = 'bar';
    this.material = 'marimba';
    this.selection = null; // { type: 'bar'|'emitter'|'well'|'portal', id }
    this.hover = null;
    this.draft = null;
    this.dragState = null;
    this.pendingPortal = null;
    this.isErasing = false;
    this.undoStack = [];
    this.redoStack = [];
    this.lastFrameTs = 0;
    this.toastTimer = null;
    this.portalColorSeq = 1;

    this._syncAudioFromWorld();
    this._populateStaticOptions();
    this._bindEvents();
    this._syncControlsFromWorld();
    this._updateToolUI();
    this._updateMaterialUI();
    this._updateUndoRedoUI();
    this._updateThemeButton();
    this._renderSelectionInspector();

    // Seed an immediate cascade so the sculpture is alive on first frame
    for (const em of this.world.emitters) {
      if (em.enabled) spawnMarbleFromEmitter(this.world, em);
    }

    this.renderer.resize();
    this.lastFrameTs = performance.now();
    requestAnimationFrame((ts) => this._loop(ts));
  }

  _loadThemePreference() {
    try {
      const saved = localStorage.getItem('chimeworks_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage failure
    }
    return 'light';
  }

  _populateStaticOptions() {
    const presetSelect = $('select-preset');
    presetSelect.innerHTML = '';
    for (const p of PRESETS) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      presetSelect.appendChild(opt);
    }
    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'Custom / Shared';
    presetSelect.appendChild(customOpt);
    presetSelect.value = this.activePresetId;

    const scaleSelect = $('select-scale');
    scaleSelect.innerHTML = '';
    for (const key of Object.keys(SCALES)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = SCALE_LABELS[key] || key;
      scaleSelect.appendChild(opt);
    }

    const rootSelect = $('select-root');
    rootSelect.innerHTML = '';
    NOTE_NAMES.forEach((n, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = n;
      rootSelect.appendChild(opt);
    });
  }

  _syncAudioFromWorld() {
    const s = this.world.settings;
    this.audio.setBpm(s.bpm);
    this.audio.setReverb(s.reverb);
    this.audio.setDelay(s.delay);
    this.audio.setVolume(s.volume);
  }

  _syncControlsFromWorld() {
    const s = this.world.settings;
    $('select-preset').value = this.activePresetId;
    $('select-scale').value = s.scale;
    $('select-root').value = String(s.root);
    $('input-octave').value = String(s.octaveOffset);
    $('val-octave').textContent = s.octaveOffset >= 0 ? `+${s.octaveOffset}` : String(s.octaveOffset);

    $('input-bpm').value = String(Math.round(s.bpm));
    $('val-bpm').textContent = `${Math.round(s.bpm)}`;
    $('input-gravity').value = String(s.gravity);
    $('val-gravity').textContent = s.gravity === 0 ? '0G' : `${s.gravity.toFixed(2)}g`;
    $('input-bounce').value = String(s.bounciness);
    $('val-bounce').textContent = `${Math.round(s.bounciness * 100)}%`;

    $('input-reverb').value = String(s.reverb);
    $('val-reverb').textContent = `${Math.round(s.reverb * 100)}%`;
    $('input-delay').value = String(s.delay);
    $('val-delay').textContent = `${Math.round(s.delay * 100)}%`;
    $('input-volume').value = String(s.volume);
    $('val-volume').textContent = `${Math.round(s.volume * 100)}%`;

    this._updatePlayButton();
  }

  _updatePlayButton() {
    const btn = $('btn-play');
    btn.setAttribute('aria-pressed', String(this.running));
    btn.title = this.running ? 'Pause (Space)' : 'Play (Space)';
    btn.innerHTML = this.running
      ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg><span>Pause</span>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 5.5v13l11-6.5L7 5.5z" fill="currentColor"/></svg><span>Play</span>';
  }

  _updateThemeButton() {
    const btn = $('btn-theme');
    btn.title = this.theme === 'dark' ? 'Switch to Light Atelier' : 'Switch to Warm Studio';
    btn.innerHTML = this.theme === 'dark'
      ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M19.2 14.5A7.6 7.6 0 0 1 9.5 4.8a7.8 7.8 0 1 0 9.7 9.7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  }

  _updateMuteButton() {
    const btn = $('btn-mute');
    btn.setAttribute('aria-pressed', String(this.audio.muted));
    btn.title = this.audio.muted ? 'Unmute audio' : 'Mute audio';
    btn.innerHTML = this.audio.muted
      ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M16.5 9.5l4 5M20.5 9.5l-4 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M16 9a4.2 4.2 0 0 1 0 6M18.6 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }

  _updateToolUI() {
    const buttons = document.querySelectorAll('[data-tool]');
    buttons.forEach((btn) => {
      const active = btn.dataset.tool === this.tool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const matTray = $('material-tray');
    matTray.classList.toggle('is-hidden', this.tool !== 'bar');

    const cursorMap = {
      bar: 'crosshair',
      emitter: 'crosshair',
      well: 'copy',
      portal: 'crosshair',
      select: 'default',
      erase: 'not-allowed',
    };
    this.canvas.style.cursor = cursorMap[this.tool] || 'default';
  }

  _updateMaterialUI() {
    MATERIAL_LIST.forEach((mat) => {
      const btn = $(`mat-${mat}`);
      if (!btn) return;
      const active = this.material === mat;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      const dot = btn.querySelector('.mat-dot');
      if (dot) dot.style.backgroundColor = getMaterialColor(mat, this.theme);
    });
  }

  _updateUndoRedoUI() {
    $('btn-undo').disabled = this.undoStack.length === 0;
    $('btn-redo').disabled = this.redoStack.length === 0;
  }

  _pushUndo() {
    const snap = JSON.stringify(serializePatch(this.world));
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.redoStack = [];
    this._updateUndoRedoUI();
  }

  undo() {
    if (this.undoStack.length === 0) return;
    this.redoStack.push(JSON.stringify(serializePatch(this.world)));
    const prev = JSON.parse(this.undoStack.pop());
    this._restoreSnapshot(prev);
    this._updateUndoRedoUI();
    this._showToast('Undid last change');
  }

  redo() {
    if (this.redoStack.length === 0) return;
    this.undoStack.push(JSON.stringify(serializePatch(this.world)));
    const next = JSON.parse(this.redoStack.pop());
    this._restoreSnapshot(next);
    this._updateUndoRedoUI();
    this._showToast('Redid change');
  }

  _restoreSnapshot(patch) {
    const marbles = this.world.marbles;
    this.world = createWorld(patch);
    this.world.marbles = marbles;
    this.selection = null;
    this._syncAudioFromWorld();
    this._syncControlsFromWorld();
    this._renderSelectionInspector();
  }

  loadPreset(presetId) {
    this._pushUndo();
    const patch = getPresetById(presetId);
    this.world = createWorld(patch);
    this.activePresetId = presetId;
    this.selection = null;
    this.pendingPortal = null;
    this.draft = null;
    this._syncAudioFromWorld();
    this._syncControlsFromWorld();
    this._renderSelectionInspector();
    for (const em of this.world.emitters) {
      if (em.enabled) spawnMarbleFromEmitter(this.world, em);
    }
    this._showToast(`Loaded "${patch.name}"`);
  }

  async _unlockAudio() {
    const wasUnlocked = this.audio.unlocked;
    const ok = await this.audio.unlock();
    if (ok && !wasUnlocked) {
      const hint = $('audio-hint');
      if (hint) hint.classList.add('is-dismissed');
    }
  }

  _showToast(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    // First-gesture audio unlock
    const unlockOnce = () => {
      this._unlockAudio();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    // Transport & top controls
    $('btn-play').addEventListener('click', () => {
      this._unlockAudio();
      this.running = !this.running;
      this._updatePlayButton();
    });

    $('btn-drop').addEventListener('click', () => {
      this._unlockAudio();
      if (this.world.emitters.length > 0) {
        for (const em of this.world.emitters) {
          spawnMarbleFromEmitter(this.world, em);
        }
      } else {
        spawnDropMarble(this.world, WORLD_WIDTH / 2, 100);
      }
    });

    $('btn-clear-marbles').addEventListener('click', () => {
      this.world.marbles = [];
      this._showToast('Cleared active marbles');
    });

    $('btn-undo').addEventListener('click', () => this.undo());
    $('btn-redo').addEventListener('click', () => this.redo());

    $('select-preset').addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && val !== 'custom') {
        this._unlockAudio();
        this.loadPreset(val);
      }
    });

    $('btn-share').addEventListener('click', async () => {
      const patch = serializePatch(this.world);
      const hash = encodePatchToHash(patch);
      history.replaceState(null, '', hash);
      const url = window.location.href;
      try {
        await navigator.clipboard.writeText(url);
        this._showToast('Share link copied to clipboard');
      } catch {
        this._showToast('URL hash updated — copy address bar to share');
      }
    });

    $('btn-theme').addEventListener('click', () => {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      this.renderer.setTheme(this.theme);
      document.documentElement.dataset.theme = this.theme;
      try {
        localStorage.setItem('chimeworks_theme', this.theme);
      } catch {
        // ignore
      }
      this._updateThemeButton();
      this._updateMaterialUI();
    });

    $('btn-mute').addEventListener('click', () => {
      this._unlockAudio();
      this.audio.setMuted(!this.audio.muted);
      this._updateMuteButton();
    });

    // Responsive inspector toggle
    $('btn-inspector-toggle').addEventListener('click', () => {
      const drawer = $('inspector-panel');
      drawer.classList.toggle('is-open');
    });
    $('btn-inspector-close').addEventListener('click', () => {
      $('inspector-panel').classList.remove('is-open');
    });

    // Tool dock buttons
    document.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tool = btn.dataset.tool;
        this.pendingPortal = null;
        this.draft = null;
        this._updateToolUI();
      });
    });

    // Material swatches
    MATERIAL_LIST.forEach((mat) => {
      const btn = $(`mat-${mat}`);
      if (!btn) return;
      btn.addEventListener('click', () => {
        this.material = mat;
        this._updateMaterialUI();
        // Also audition note if audio unlocked
        if (this.audio.unlocked) {
          const note = lengthToNote(155, {
            scale: this.world.settings.scale,
            root: this.world.settings.root,
            octaveOffset: this.world.settings.octaveOffset,
            material: mat,
          });
          this.audio.triggerNote({ freq: note.freq, material: mat, velocity: 0.45, pan: 0 });
        }
      });
    });

    // Inspector global controls
    $('select-scale').addEventListener('change', (e) => {
      this._pushUndo();
      this.world.settings.scale = e.target.value;
      this._renderSelectionInspector();
    });
    $('select-root').addEventListener('change', (e) => {
      this._pushUndo();
      this.world.settings.root = Number(e.target.value);
      this._renderSelectionInspector();
    });
    $('input-octave').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.octaveOffset = v;
      $('val-octave').textContent = v >= 0 ? `+${v}` : String(v);
      this._renderSelectionInspector();
    });
    $('input-bpm').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.bpm = v;
      $('val-bpm').textContent = `${Math.round(v)}`;
      this.audio.setBpm(v);
    });
    $('input-gravity').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.gravity = v;
      $('val-gravity').textContent = v === 0 ? '0G' : `${v.toFixed(2)}g`;
    });
    $('btn-zero-g').addEventListener('click', () => {
      this._pushUndo();
      this.world.settings.gravity = 0;
      $('input-gravity').value = '0';
      $('val-gravity').textContent = '0G';
      this._showToast('Gravity set to 0G');
    });
    $('input-bounce').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.bounciness = v;
      $('val-bounce').textContent = `${Math.round(v * 100)}%`;
    });
    $('input-reverb').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.reverb = v;
      $('val-reverb').textContent = `${Math.round(v * 100)}%`;
      this.audio.setReverb(v);
    });
    $('input-delay').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.delay = v;
      $('val-delay').textContent = `${Math.round(v * 100)}%`;
      this.audio.setDelay(v);
    });
    $('input-volume').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.world.settings.volume = v;
      $('val-volume').textContent = `${Math.round(v * 100)}%`;
      this.audio.setVolume(v);
    });

    // Patch actions
    $('btn-export').addEventListener('click', () => {
      const patch = serializePatch(this.world);
      const blob = new Blob([JSON.stringify(patch, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (patch.name || 'sculpture').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.href = url;
      a.download = `${slug}.chimeworks.json`;
      a.click();
      URL.revokeObjectURL(url);
      this._showToast('Exported patch JSON');
    });

    $('btn-import').addEventListener('click', () => {
      $('input-import-file').click();
    });
    $('input-import-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = validatePatch(JSON.parse(text));
        if (!parsed) throw new Error('Invalid format');
        this._pushUndo();
        this.world = createWorld(parsed);
        this.activePresetId = 'custom';
        this.selection = null;
        this._syncAudioFromWorld();
        this._syncControlsFromWorld();
        this._renderSelectionInspector();
        for (const em of this.world.emitters) {
          if (em.enabled) spawnMarbleFromEmitter(this.world, em);
        }
        this._showToast(`Imported "${parsed.name}"`);
      } catch {
        this._showToast('Could not read patch file');
      } finally {
        e.target.value = '';
      }
    });

    $('btn-clear-all').addEventListener('click', () => {
      this._pushUndo();
      this.world.bars = [];
      this.world.emitters = [];
      this.world.wells = [];
      this.world.portals = [];
      this.world.marbles = [];
      this.world.name = 'Blank Canvas';
      this.activePresetId = 'custom';
      this.selection = null;
      this.pendingPortal = null;
      this.draft = null;
      $('select-preset').value = 'custom';
      this._renderSelectionInspector();
      this._showToast('Cleared canvas');
    });

    // Canvas pointer interactions
    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    this.canvas.addEventListener('dblclick', (e) => this._onDoubleClick(e));

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
  }

  _hitTest(wx, wy) {
    // 1. If a bar is selected, check its endpoints first for resizing
    if (this.selection && this.selection.type === 'bar') {
      const sb = this.world.bars.find((b) => b.id === this.selection.id);
      if (sb) {
        if (Math.hypot(wx - sb.x1, wy - sb.y1) <= 13) {
          return { type: 'bar_end', id: sb.id, end: 1 };
        }
        if (Math.hypot(wx - sb.x2, wy - sb.y2) <= 13) {
          return { type: 'bar_end', id: sb.id, end: 2 };
        }
      }
    }

    // 2. Emitters
    for (let i = this.world.emitters.length - 1; i >= 0; i--) {
      const em = this.world.emitters[i];
      if (Math.hypot(wx - em.x, wy - em.y) <= 22) {
        return { type: 'emitter', id: em.id };
      }
    }

    // 3. Portals
    for (let i = this.world.portals.length - 1; i >= 0; i--) {
      const p = this.world.portals[i];
      if (Math.hypot(wx - p.x, wy - p.y) <= p.radius + 6) {
        return { type: 'portal', id: p.id };
      }
    }

    // 4. Gravity wells (center medallion)
    for (let i = this.world.wells.length - 1; i >= 0; i--) {
      const w = this.world.wells[i];
      if (Math.hypot(wx - w.x, wy - w.y) <= 24) {
        return { type: 'well', id: w.id };
      }
    }

    // 5. Resonator bars
    for (let i = this.world.bars.length - 1; i >= 0; i--) {
      const b = this.world.bars[i];
      if (distanceToSegment(wx, wy, b.x1, b.y1, b.x2, b.y2) <= 12) {
        return { type: 'bar', id: b.id };
      }
    }

    return null;
  }

  _snapEnd(x1, y1, x2, y2, snapAngle) {
    if (!snapAngle) return { x: x2, y: y2 };
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const step = Math.PI / 12; // 15 deg
    const snapped = Math.round(Math.atan2(dy, dx) / step) * step;
    return {
      x: x1 + Math.cos(snapped) * len,
      y: y1 + Math.sin(snapped) * len,
    };
  }

  _onPointerDown(e) {
    if (e.button !== 0) return;
    this._unlockAudio();
    this.canvas.setPointerCapture(e.pointerId);
    const pt = this.renderer.screenToWorld(e.clientX, e.clientY);
    const wx = clamp(pt.x, 12, WORLD_WIDTH - 12);
    const wy = clamp(pt.y, 12, WORLD_HEIGHT - 12);

    if (this.tool === 'bar') {
      this.draft = { type: 'bar', x1: wx, y1: wy, x2: wx, y2: wy, material: this.material };
      return;
    }

    if (this.tool === 'emitter') {
      this.draft = { type: 'emitter', x1: wx, y1: wy, x2: wx, y2: wy + 50 };
      return;
    }

    if (this.tool === 'well') {
      this._pushUndo();
      const well = {
        id: nextId('well'),
        x: wx,
        y: wy,
        radius: 300,
        strength: 1.0,
        polarity: e.shiftKey ? -1 : 1,
        pulse: 1,
      };
      this.world.wells.push(well);
      this.selection = { type: 'well', id: well.id };
      this._renderSelectionInspector();
      this._showToast(well.polarity >= 0 ? 'Added attractor well' : 'Added repulsor bumper');
      return;
    }

    if (this.tool === 'portal') {
      if (!this.pendingPortal) {
        const colorIndex = this.portalColorSeq;
        this.portalColorSeq += 1;
        this.pendingPortal = { x: wx, y: wy, pairId: nextId('pair'), colorIndex };
        this.draft = { type: 'portal_pending', x1: wx, y1: wy, x2: wx, y2: wy, colorIndex };
        this._showToast('Click a second spot to place Portal B');
      } else {
        this._pushUndo();
        const a = {
          id: nextId('prt'),
          pairId: this.pendingPortal.pairId,
          x: this.pendingPortal.x,
          y: this.pendingPortal.y,
          radius: 28,
          exitAngle: null,
          colorIndex: this.pendingPortal.colorIndex,
          pulse: 1,
        };
        const b = {
          id: nextId('prt'),
          pairId: this.pendingPortal.pairId,
          x: wx,
          y: wy,
          radius: 28,
          exitAngle: null,
          colorIndex: this.pendingPortal.colorIndex,
          pulse: 1,
        };
        this.world.portals.push(a, b);
        this.selection = { type: 'portal', id: b.id };
        this.pendingPortal = null;
        this.draft = null;
        this._renderSelectionInspector();
        this._showToast('Linked portal pair created');
      }
      return;
    }

    if (this.tool === 'erase') {
      this.isErasing = true;
      this._eraseAt(wx, wy);
      return;
    }

    // Select & drag tool
    const hit = this._hitTest(wx, wy);
    if (!hit) {
      this.selection = null;
      this._renderSelectionInspector();
      return;
    }

    if (hit.type === 'bar_end') {
      const bar = this.world.bars.find((b) => b.id === hit.id);
      if (bar) {
        this._pushUndo();
        this.dragState = { mode: 'bar_end', bar, end: hit.end };
      }
      return;
    }

    this.selection = { type: hit.type, id: hit.id };
    this._renderSelectionInspector();
    const target = this._getEntityBySelection(this.selection);
    if (target) {
      this._pushUndo();
      this.dragState = {
        mode: 'move',
        type: hit.type,
        entity: target,
        startX: wx,
        startY: wy,
        orig: hit.type === 'bar'
          ? { x1: target.x1, y1: target.y1, x2: target.x2, y2: target.y2 }
          : { x: target.x, y: target.y },
      };
    }
  }

  _onPointerMove(e) {
    const pt = this.renderer.screenToWorld(e.clientX, e.clientY);
    const wx = clamp(pt.x, 12, WORLD_WIDTH - 12);
    const wy = clamp(pt.y, 12, WORLD_HEIGHT - 12);

    if (this.draft) {
      if (this.draft.type === 'bar') {
        const snapped = this._snapEnd(this.draft.x1, this.draft.y1, wx, wy, e.shiftKey);
        this.draft.x2 = snapped.x;
        this.draft.y2 = snapped.y;
      } else if (this.draft.type === 'emitter' || this.draft.type === 'portal_pending') {
        this.draft.x2 = wx;
        this.draft.y2 = wy;
      }
      return;
    }

    if (this.isErasing) {
      this._eraseAt(wx, wy);
      return;
    }

    if (this.dragState) {
      if (this.dragState.mode === 'bar_end') {
        const { bar, end } = this.dragState;
        if (end === 1) {
          const snapped = this._snapEnd(bar.x2, bar.y2, wx, wy, e.shiftKey);
          bar.x1 = snapped.x;
          bar.y1 = snapped.y;
        } else {
          const snapped = this._snapEnd(bar.x1, bar.y1, wx, wy, e.shiftKey);
          bar.x2 = snapped.x;
          bar.y2 = snapped.y;
        }
        this._renderSelectionInspector();
      } else if (this.dragState.mode === 'move') {
        const dx = wx - this.dragState.startX;
        const dy = wy - this.dragState.startY;
        if (this.dragState.type === 'bar') {
          this.dragState.entity.x1 = this.dragState.orig.x1 + dx;
          this.dragState.entity.y1 = this.dragState.orig.y1 + dy;
          this.dragState.entity.x2 = this.dragState.orig.x2 + dx;
          this.dragState.entity.y2 = this.dragState.orig.y2 + dy;
        } else {
          this.dragState.entity.x = this.dragState.orig.x + dx;
          this.dragState.entity.y = this.dragState.orig.y + dy;
        }
      }
      return;
    }

    this.hover = this._hitTest(wx, wy);
  }

  _onPointerUp(e) {
    if (this.canvas.hasPointerCapture && e.pointerId !== undefined) {
      try {
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    this.isErasing = false;
    this.dragState = null;

    if (this.draft && this.draft.type === 'bar') {
      const len = Math.hypot(this.draft.x2 - this.draft.x1, this.draft.y2 - this.draft.y1);
      if (len >= MIN_BAR_LENGTH) {
        this._pushUndo();
        const mat = MATERIALS[this.draft.material] || MATERIALS.marimba;
        const bar = {
          id: nextId('bar'),
          x1: this.draft.x1,
          y1: this.draft.y1,
          x2: this.draft.x2,
          y2: this.draft.y2,
          material: mat.id,
          restitution: mat.restitution,
          vibAmp: 5,
          vibPhase: 0,
          glow: 0.7,
          lastNote: '',
          lastNoteTimer: 0,
        };
        this.world.bars.push(bar);
        this.selection = { type: 'bar', id: bar.id };
        const note = lengthToNote(len, {
          scale: this.world.settings.scale,
          root: this.world.settings.root,
          octaveOffset: this.world.settings.octaveOffset,
          material: bar.material,
        });
        bar.lastNote = note.noteName;
        bar.lastNoteTimer = 1.0;
        this.audio.triggerNote({
          freq: note.freq,
          material: bar.material,
          velocity: 0.45,
          pan: clamp(((bar.x1 + bar.x2) / 2 / WORLD_WIDTH) * 1.5 - 0.75, -0.75, 0.75),
        });
        this._renderSelectionInspector();
      }
      this.draft = null;
    } else if (this.draft && this.draft.type === 'emitter') {
      this._pushUndo();
      const dx = this.draft.x2 - this.draft.x1;
      const dy = this.draft.y2 - this.draft.y1;
      const dist = Math.hypot(dx, dy);
      const angle = dist > 10 ? Math.atan2(dy, dx) : Math.PI / 2;
      const speed = dist > 10 ? clamp(Math.round(dist * 2.2), 60, 560) : 110;
      const em = {
        id: nextId('em'),
        x: this.draft.x1,
        y: this.draft.y1,
        angle,
        speed,
        intervalBeats: 2,
        phase: 0.8,
        pulse: 1,
        enabled: true,
      };
      this.world.emitters.push(em);
      spawnMarbleFromEmitter(this.world, em);
      this.selection = { type: 'emitter', id: em.id };
      this._renderSelectionInspector();
      this.draft = null;
    }
  }

  _onDoubleClick(e) {
    if (this.tool !== 'select') return;
    this._unlockAudio();
    const pt = this.renderer.screenToWorld(e.clientX, e.clientY);
    spawnDropMarble(this.world, clamp(pt.x, 20, WORLD_WIDTH - 20), clamp(pt.y, 20, WORLD_HEIGHT - 20));
  }

  _eraseAt(wx, wy) {
    const hit = this._hitTest(wx, wy);
    if (!hit) return;
    this._pushUndo();
    this._removeEntity(hit);
  }

  _removeEntity(ref) {
    if (!ref) return;
    if (ref.type === 'bar') {
      this.world.bars = this.world.bars.filter((b) => b.id !== ref.id);
    } else if (ref.type === 'emitter') {
      this.world.emitters = this.world.emitters.filter((e) => e.id !== ref.id);
    } else if (ref.type === 'well') {
      this.world.wells = this.world.wells.filter((w) => w.id !== ref.id);
    } else if (ref.type === 'portal') {
      const target = this.world.portals.find((p) => p.id === ref.id);
      if (target) {
        this.world.portals = this.world.portals.filter((p) => p.pairId !== target.pairId);
      }
    }
    if (this.selection && this.selection.id === ref.id) {
      this.selection = null;
    }
    this._renderSelectionInspector();
  }

  _getEntityBySelection(sel) {
    if (!sel) return null;
    if (sel.type === 'bar') return this.world.bars.find((b) => b.id === sel.id) || null;
    if (sel.type === 'emitter') return this.world.emitters.find((e) => e.id === sel.id) || null;
    if (sel.type === 'well') return this.world.wells.find((w) => w.id === sel.id) || null;
    if (sel.type === 'portal') return this.world.portals.find((p) => p.id === sel.id) || null;
    return null;
  }

  _onKeyDown(e) {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      this.running = !this.running;
      this._updatePlayButton();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selection) {
        e.preventDefault();
        this._pushUndo();
        this._removeEntity(this.selection);
      }
      return;
    }
    if (e.key.toLowerCase() === 'd') {
      for (const em of this.world.emitters) spawnMarbleFromEmitter(this.world, em);
      return;
    }
    if (e.key.toLowerCase() === 'm') {
      this.world.marbles = [];
      return;
    }
    const toolKeys = { '1': 'bar', '2': 'emitter', '3': 'well', '4': 'portal', '5': 'select', '6': 'erase' };
    if (toolKeys[e.key]) {
      this.tool = toolKeys[e.key];
      this.pendingPortal = null;
      this.draft = null;
      this._updateToolUI();
    }
  }

  _renderSelectionInspector() {
    const container = $('selection-inspector');
    const entity = this._getEntityBySelection(this.selection);
    if (!entity) {
      container.innerHTML = '<p class="inspector-empty">Select a bar, emitter, well, or portal with the Select tool (5) to fine-tune it.</p>';
      return;
    }

    if (this.selection.type === 'bar') {
      const note = lengthToNote(barLength(entity), {
        scale: this.world.settings.scale,
        root: this.world.settings.root,
        octaveOffset: this.world.settings.octaveOffset,
        material: entity.material,
      });
      container.innerHTML = `
        <div class="sel-header">
          <strong>Resonator Bar</strong>
          <span class="mono-badge">${note.noteName} · ${Math.round(barLength(entity))}px</span>
        </div>
        <label class="field-row">
          <span>Material</span>
          <select id="sel-bar-mat">
            ${MATERIAL_LIST.map((m) => `<option value="${m}" ${entity.material === m ? 'selected' : ''}>${MATERIALS[m].label}</option>`).join('')}
          </select>
        </label>
        <label class="field-slider">
          <div class="slider-head"><span>Bounce</span><span id="sel-val-rest">${Math.round(entity.restitution * 100)}%</span></div>
          <input id="sel-bar-rest" type="range" min="0.4" max="1.25" step="0.02" value="${entity.restitution}" />
        </label>
        <button id="sel-btn-delete" class="btn-subtle btn-danger" type="button">Delete Bar</button>
      `;
      $('sel-bar-mat').addEventListener('change', (e) => {
        this._pushUndo();
        entity.material = e.target.value;
        entity.restitution = MATERIALS[entity.material].restitution;
        this._renderSelectionInspector();
      });
      $('sel-bar-rest').addEventListener('input', (e) => {
        entity.restitution = Number(e.target.value);
        $('sel-val-rest').textContent = `${Math.round(entity.restitution * 100)}%`;
      });
      $('sel-btn-delete').addEventListener('click', () => {
        this._pushUndo();
        this._removeEntity(this.selection);
      });
      return;
    }

    if (this.selection.type === 'emitter') {
      const deg = Math.round((entity.angle * 180) / Math.PI);
      container.innerHTML = `
        <div class="sel-header">
          <strong>Marble Emitter</strong>
          <button id="sel-em-toggle" class="btn-chip" type="button">${entity.enabled ? 'Active' : 'Muted'}</button>
        </div>
        <label class="field-slider">
          <div class="slider-head"><span>Interval</span><span id="sel-val-int">${entity.intervalBeats} beats</span></div>
          <input id="sel-em-int" type="range" min="0.5" max="8" step="0.5" value="${entity.intervalBeats}" />
        </label>
        <label class="field-slider">
          <div class="slider-head"><span>Speed</span><span id="sel-val-spd">${Math.round(entity.speed)} px/s</span></div>
          <input id="sel-em-spd" type="range" min="0" max="560" step="10" value="${entity.speed}" />
        </label>
        <label class="field-slider">
          <div class="slider-head"><span>Angle</span><span id="sel-val-ang">${deg}°</span></div>
          <input id="sel-em-ang" type="range" min="-180" max="180" step="2" value="${deg}" />
        </label>
        <button id="sel-btn-delete" class="btn-subtle btn-danger" type="button">Delete Emitter</button>
      `;
      $('sel-em-toggle').addEventListener('click', () => {
        entity.enabled = !entity.enabled;
        this._renderSelectionInspector();
      });
      $('sel-em-int').addEventListener('input', (e) => {
        entity.intervalBeats = Number(e.target.value);
        $('sel-val-int').textContent = `${entity.intervalBeats} beats`;
      });
      $('sel-em-spd').addEventListener('input', (e) => {
        entity.speed = Number(e.target.value);
        $('sel-val-spd').textContent = `${Math.round(entity.speed)} px/s`;
      });
      $('sel-em-ang').addEventListener('input', (e) => {
        const d = Number(e.target.value);
        entity.angle = (d * Math.PI) / 180;
        $('sel-val-ang').textContent = `${d}°`;
      });
      $('sel-btn-delete').addEventListener('click', () => {
        this._pushUndo();
        this._removeEntity(this.selection);
      });
      return;
    }

    if (this.selection.type === 'well') {
      container.innerHTML = `
        <div class="sel-header">
          <strong>Gravity Well</strong>
          <button id="sel-well-pol" class="btn-chip" type="button">${entity.polarity >= 0 ? 'Attract (+)' : 'Repel (−)'}</button>
        </div>
        <label class="field-slider">
          <div class="slider-head"><span>Strength</span><span id="sel-val-str">${entity.strength.toFixed(2)}×</span></div>
          <input id="sel-well-str" type="range" min="0.2" max="2.5" step="0.05" value="${entity.strength}" />
        </label>
        <label class="field-slider">
          <div class="slider-head"><span>Radius</span><span id="sel-val-rad">${Math.round(entity.radius)}px</span></div>
          <input id="sel-well-rad" type="range" min="80" max="640" step="10" value="${entity.radius}" />
        </label>
        <button id="sel-btn-delete" class="btn-subtle btn-danger" type="button">Delete Well</button>
      `;
      $('sel-well-pol').addEventListener('click', () => {
        entity.polarity = entity.polarity >= 0 ? -1 : 1;
        this._renderSelectionInspector();
      });
      $('sel-well-str').addEventListener('input', (e) => {
        entity.strength = Number(e.target.value);
        $('sel-val-str').textContent = `${entity.strength.toFixed(2)}×`;
      });
      $('sel-well-rad').addEventListener('input', (e) => {
        entity.radius = Number(e.target.value);
        $('sel-val-rad').textContent = `${Math.round(entity.radius)}px`;
      });
      $('sel-btn-delete').addEventListener('click', () => {
        this._pushUndo();
        this._removeEntity(this.selection);
      });
      return;
    }

    if (this.selection.type === 'portal') {
      const deg = entity.exitAngle === null ? 90 : Math.round((entity.exitAngle * 180) / Math.PI);
      container.innerHTML = `
        <div class="sel-header">
          <strong>Linked Portal</strong>
          <button id="sel-prt-dir" class="btn-chip" type="button">${entity.exitAngle === null ? 'Preserve Vec' : 'Fixed Exit'}</button>
        </div>
        ${entity.exitAngle !== null ? `
        <label class="field-slider">
          <div class="slider-head"><span>Exit Angle</span><span id="sel-val-pang">${deg}°</span></div>
          <input id="sel-prt-ang" type="range" min="-180" max="180" step="2" value="${deg}" />
        </label>` : ''}
        <button id="sel-btn-delete" class="btn-subtle btn-danger" type="button">Delete Portal Pair</button>
      `;
      $('sel-prt-dir').addEventListener('click', () => {
        entity.exitAngle = entity.exitAngle === null ? Math.PI / 2 : null;
        this._renderSelectionInspector();
      });
      const angEl = $('sel-prt-ang');
      if (angEl) {
        angEl.addEventListener('input', (e) => {
          const d = Number(e.target.value);
          entity.exitAngle = (d * Math.PI) / 180;
          $('sel-val-pang').textContent = `${d}°`;
        });
      }
      $('sel-btn-delete').addEventListener('click', () => {
        this._pushUndo();
        this._removeEntity(this.selection);
      });
    }
  }

  _handleWorldEvent(ev) {
    if (ev.type === 'hit') {
      const bar = ev.bar;
      const note = lengthToNote(barLength(bar), {
        scale: this.world.settings.scale,
        root: this.world.settings.root,
        octaveOffset: this.world.settings.octaveOffset,
        material: bar.material,
      });
      bar.lastNote = note.noteName;
      bar.lastNoteTimer = 0.9;

      const vel = clamp(ev.impactSpeed / 520, 0.16, 1.0);
      const pan = clamp((ev.hitX / WORLD_WIDTH) * 1.5 - 0.75, -0.75, 0.75);
      this.audio.triggerNote({
        freq: note.freq,
        midi: note.midi,
        material: bar.material,
        velocity: vel,
        pan,
      });
      this.renderer.spawnHitFx(ev.hitX, ev.hitY, bar.material, vel);

      const readout = $('last-note-readout');
      if (readout) {
        readout.textContent = `${note.noteName} · ${MATERIALS[bar.material].label}`;
      }
    } else if (ev.type === 'portal') {
      this.renderer.spawnPortalFx(ev.from.x, ev.from.y, ev.from.colorIndex);
      this.renderer.spawnPortalFx(ev.to.x, ev.to.y, ev.to.colorIndex);
    }
  }

  _loop(ts) {
    const dt = clamp((ts - this.lastFrameTs) / 1000, 0, 0.05);
    this.lastFrameTs = ts;

    if (this.running) {
      stepWorld(this.world, dt, (ev) => this._handleWorldEvent(ev));
    }
    this.renderer.updateFx(dt);
    this.renderer.render(this.world, {
      selection: this.selection,
      hover: this.hover,
      draft: this.draft,
    });

    const marbleCount = $('marble-count');
    if (marbleCount) {
      marbleCount.textContent = `${this.world.marbles.length}`;
    }

    requestAnimationFrame((nextTs) => this._loop(nextTs));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__chimeworks = new ChimeworksApp();
});
