import { clamp } from './music.js';

const MAX_VOICES = 24;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.dryGain = null;
    this.reverbSend = null;
    this.reverbNode = null;
    this.reverbReturn = null;
    this.delaySend = null;
    this.delayNodeL = null;
    this.delayNodeR = null;
    this.delayFeedbackL = null;
    this.delayFeedbackR = null;
    this.delayReturn = null;
    this.noiseBuffer = null;

    this.volume = 0.78;
    this.muted = false;
    this.reverbMix = 0.32;
    this.delayMix = 0.22;
    this.bpm = 92;
    this.activeVoices = 0;
    this.unlocked = false;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master dynamics + output
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Dry bus
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 0.88;
    this.dryGain.connect(this.compressor);

    // Synthesized warm hall stereo reverb
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = this.reverbMix;
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this._createImpulseResponse(ctx, 2.1, 2.8);
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.9;
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbReturn);
    this.reverbReturn.connect(this.compressor);

    // Stereo ping-pong dotted-eighth delay
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = this.delayMix;
    this.delayNodeL = ctx.createDelay(2.0);
    this.delayNodeR = ctx.createDelay(2.0);
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2600;
    this.delayFeedbackL = ctx.createGain();
    this.delayFeedbackR = ctx.createGain();
    this.delayFeedbackL.gain.value = 0.34;
    this.delayFeedbackR.gain.value = 0.30;

    const merger = ctx.createChannelMerger(2);
    this.delayReturn = ctx.createGain();
    this.delayReturn.gain.value = 0.72;

    this.delaySend.connect(delayFilter);
    delayFilter.connect(this.delayNodeL);
    this.delayNodeL.connect(this.delayFeedbackL);
    this.delayFeedbackL.connect(this.delayNodeR);
    this.delayNodeR.connect(this.delayFeedbackR);
    this.delayFeedbackR.connect(this.delayNodeL);
    this.delayNodeL.connect(merger, 0, 0);
    this.delayNodeR.connect(merger, 0, 1);
    merger.connect(this.delayReturn);
    this.delayReturn.connect(this.compressor);

    // Reusable short noise buffer for mallet clicks & woodblocks
    this.noiseBuffer = this._createNoiseBuffer(ctx, 0.25);
    this._updateDelayTime();
    return ctx;
  }

  _createImpulseResponse(ctx, duration, decay) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.012)));
        const white = Math.random() * 2 - 1;
        // Subtle low-pass smoothing for a warm wooden concert room tail
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  _createNoiseBuffer(ctx, duration) {
    const length = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _updateDelayTime() {
    if (!this.ctx || !this.delayNodeL || !this.delayNodeR) return;
    const beatSec = 60 / clamp(this.bpm, 40, 220);
    const dottedEighth = clamp(beatSec * 0.75, 0.14, 1.4);
    const quarter = clamp(beatSec * 0.5, 0.12, 1.2);
    const now = this.ctx.currentTime;
    this.delayNodeL.delayTime.setTargetAtTime(dottedEighth, now, 0.04);
    this.delayNodeR.delayTime.setTargetAtTime(quarter, now, 0.04);
  }

  async unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    this.unlocked = ctx.state === 'running';
    return this.unlocked;
  }

  setVolume(val) {
    this.volume = clamp(val, 0, 1);
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setReverb(wet) {
    this.reverbMix = clamp(wet, 0, 1);
    if (this.reverbSend && this.ctx) {
      this.reverbSend.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.03);
    }
  }

  setDelay(wet) {
    this.delayMix = clamp(wet, 0, 1);
    if (this.delaySend && this.ctx) {
      this.delaySend.gain.setTargetAtTime(this.delayMix, this.ctx.currentTime, 0.03);
    }
  }

  setBpm(bpm) {
    this.bpm = clamp(bpm, 40, 220);
    this._updateDelayTime();
  }

  _trackVoice(durationSec) {
    this.activeVoices += 1;
    setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil(durationSec * 1000) + 40);
  }

  triggerNote({ freq, material = 'marimba', velocity = 0.7, pan = 0 }) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (this.activeVoices >= MAX_VOICES) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = clamp(velocity, 0.08, 1.0);
    const f = clamp(freq, 45, 4200);

    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -0.75, 0.75);
    panner.connect(this.dryGain);
    panner.connect(this.reverbSend);
    if (material !== 'sub') {
      panner.connect(this.delaySend);
    }

    let duration = 0.9;
    switch (material) {
      case 'bell':
        duration = this._playBell(ctx, now, f, vel, panner);
        break;
      case 'glass':
        duration = this._playGlass(ctx, now, f, vel, panner);
        break;
      case 'sub':
        duration = this._playSub(ctx, now, f, vel, panner);
        break;
      case 'perc':
        duration = this._playPerc(ctx, now, f, vel, panner);
        break;
      case 'marimba':
      default:
        duration = this._playMarimba(ctx, now, f, vel, panner);
        break;
    }

    this._trackVoice(duration);
  }

  _playMarimba(ctx, now, freq, vel, dest) {
    const dur = 0.65;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.42, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    env.connect(dest);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc1.connect(env);

    // Classic marimba 4th harmonic overtone decays quickly
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.linearRampToValueAtTime(vel * 0.14, now + 0.002);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    overtoneGain.connect(dest);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 4, now);
    osc2.connect(overtoneGain);

    // Soft wooden mallet transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(freq * 3.2, 700, 3600);
      bp.Q.value = 3.5;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(vel * 0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.03);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + 0.14);
    return dur;
  }

  _playBell(ctx, now, freq, vel, dest) {
    const dur = 1.9;
    const partials = [
      { ratio: 1.0, amp: 0.24, decay: 1.85 },
      { ratio: 2.0, amp: 0.11, decay: 1.15 },
      { ratio: 2.76, amp: 0.085, decay: 0.85 },
      { ratio: 5.4, amp: 0.04, decay: 0.42 },
    ];

    partials.forEach((p, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * p.ratio, now);
      if (idx === 1) {
        osc.detune.setValueAtTime(4, now);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vel * p.amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + p.decay + 0.03);
    });
    return dur;
  }

  _playGlass(ctx, now, freq, vel, dest) {
    const dur = 1.65;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.2, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    env.connect(dest);

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.value = 5.2;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 2.6;
    vib.connect(vibGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    vibGain.connect(osc1.detune);
    osc1.connect(env);

    const env2 = ctx.createGain();
    env2.gain.setValueAtTime(0.0001, now);
    env2.gain.linearRampToValueAtTime(vel * 0.075, now + 0.006);
    env2.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    env2.connect(dest);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.002, now);
    osc2.connect(env2);

    const env3 = ctx.createGain();
    env3.gain.setValueAtTime(0.0001, now);
    env3.gain.linearRampToValueAtTime(vel * 0.035, now + 0.004);
    env3.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    env3.connect(dest);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.01, now);
    osc3.connect(env3);

    vib.start(now);
    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    vib.stop(now + dur + 0.02);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + 0.95);
    osc3.stop(now + 0.5);
    return dur;
  }

  _playSub(ctx, now, freq, vel, dest) {
    const dur = 0.72;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(clamp(freq * 5.2, 240, 1800), now);
    lp.frequency.exponentialRampToValueAtTime(clamp(freq * 1.4, 90, 480), now + 0.22);
    lp.Q.value = 1.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.48, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    lp.connect(env);
    env.connect(dest);

    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq * 1.06, now);
    tri.frequency.exponentialRampToValueAtTime(freq, now + 0.032);
    tri.connect(lp);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(freq, now);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(vel * 0.36, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    sine.connect(subGain);
    subGain.connect(dest);

    tri.start(now);
    sine.start(now);
    tri.stop(now + dur + 0.03);
    sine.stop(now + dur + 0.03);
    return dur;
  }

  _playPerc(ctx, now, freq, vel, dest) {
    const dur = 0.19;
    const baseF = clamp(freq * 1.35, 220, 1450);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseF * 1.55, now);
    osc.frequency.exponentialRampToValueAtTime(baseF, now + 0.028);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.36, now + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(env);
    env.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = clamp(baseF * 2.2, 1200, 4800);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(vel * 0.2, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.045);
    }

    return dur;
  }
}
