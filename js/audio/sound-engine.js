/**
 * Backsound Engine
 * - Mode 1 ('synth'): Built-in Minangkabau pentatonic instrumental (Talempong + Saluang + Gong)
 *   synthesized cleanly with Web Audio API so it works 100% offline with zero broken audio links.
 * - Mode 2 ('custom'): Custom uploaded MP3/WAV/OGG file or audio URL via HTMLAudioElement.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.delayNode = null;
    this.isPlaying = false;
    this.mode = 'synth'; // 'synth' | 'custom'
    this.volume = 0.65;
    this.schedulerId = null;
    this.stepIndex = 0;

    this.customAudio = new Audio();
    this.customAudio.loop = true;
    this.customAudio.preload = 'auto';
    this.customTrackTitle = '';
    this.customObjectUrl = null;

    this.onStateChange = null;

    // Minang-inspired pentatonic scale frequencies (D major/minor pentatonic nuance: D4, E4, F#4, A4, B4, D5, E5, F#5, A5)
    this.melodyPattern = [
      { note: 587.33, dur: 1.4, lead: true, talempong: [293.66, 440.0] },  // D5
      { note: 659.25, dur: 1.0, lead: true, talempong: null },             // E5
      { note: 739.99, dur: 1.6, lead: true, talempong: [369.99, 587.33] }, // F#5
      { note: 880.00, dur: 1.2, lead: true, talempong: null },             // A5
      { note: 739.99, dur: 1.0, lead: true, talempong: [440.0, 293.66] },  // F#5
      { note: 659.25, dur: 1.2, lead: true, talempong: null },             // E5
      { note: 587.33, dur: 1.8, lead: true, talempong: [293.66, 369.99] }, // D5
      { note: 493.88, dur: 1.2, lead: true, talempong: null },             // B4
      { note: 440.00, dur: 1.6, lead: true, talempong: [220.0, 440.0] },   // A4
      { note: 493.88, dur: 1.0, lead: true, talempong: null },             // B4
      { note: 587.33, dur: 1.4, lead: true, talempong: [293.66, 440.0] },  // D5
      { note: 659.25, dur: 1.6, lead: true, talempong: [329.63, 493.88] }, // E5
      { note: 587.33, dur: 2.0, lead: true, talempong: [293.66, 440.0] },  // D5
      { note: 440.00, dur: 1.4, lead: false, talempong: [293.66, 369.99] } // Rest/chime
    ];
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.45;

      // Soft warm lowpass filter to keep tones velvet-smooth
      this.warmFilter = this.ctx.createBiquadFilter();
      this.warmFilter.type = 'lowpass';
      this.warmFilter.frequency.value = 2600;

      // Gentle echo/reverb delay
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.34;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.28;
      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = 0.24;

      this.warmFilter.connect(this.masterGain);
      this.warmFilter.connect(this.delayNode);
      this.delayNode.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayNode.connect(this.delayWet);
      this.delayWet.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      return this.ctx.resume();
    }
    return Promise.resolve();
  }

  /** Soft Saluang-inspired bamboo flute tone */
  _playSaluang(freq, startTime, duration) {
    const osc = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(freq * 2, startTime);

    // Gentle vibrato
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.6, startTime);
    lfoGain.gain.setValueAtTime(2.8, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.08;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(0.22, startTime + 0.28);
    env.gain.exponentialRampToValueAtTime(0.15, startTime + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    subOsc.connect(subGain);
    subGain.connect(env);
    env.connect(this.warmFilter);

    osc.start(startTime);
    subOsc.start(startTime);
    lfo.start(startTime);

    osc.stop(startTime + duration + 0.05);
    subOsc.stop(startTime + duration + 0.05);
    lfo.stop(startTime + duration + 0.05);
  }

  /** Warm metallic Talempong chime */
  _playTalempong(freq, startTime) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.01, startTime);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.22;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.22, startTime + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.85);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    env.connect(this.warmFilter);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + 1.9);
    osc2.stop(startTime + 1.9);
  }

  /** Deep soft gong drone on phrase start */
  _playGong(freq, startTime) {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.18, startTime + 0.12);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 3.8);

    osc.connect(env);
    env.connect(this.warmFilter);
    osc.start(startTime);
    osc.stop(startTime + 3.9);
  }

  _scheduleNextNote() {
    if (!this.isPlaying || this.mode !== 'synth') return;

    const step = this.melodyPattern[this.stepIndex % this.melodyPattern.length];
    const now = this.ctx.currentTime + 0.05;

    if (step.lead) {
      this._playSaluang(step.note, now, step.dur * 0.95);
    }

    if (step.talempong) {
      step.talempong.forEach((tFreq, idx) => {
        this._playTalempong(tFreq, now + idx * 0.28);
      });
    }

    if (this.stepIndex % this.melodyPattern.length === 0) {
      this._playGong(146.83, now); // D3 warm gong
    }

    this.stepIndex += 1;
    this.schedulerId = window.setTimeout(() => this._scheduleNextNote(), step.dur * 780);
  }

  async play() {
    if (this.isPlaying) return;

    if (this.mode === 'custom' && this.customAudio.src) {
      this.customAudio.volume = this.volume;
      try {
        await this.customAudio.play();
        this.isPlaying = true;
        this._notify();
      } catch {
        // Fallback to synth if custom audio fails
        this.mode = 'synth';
        await this.play();
      }
      return;
    }

    await this._ensureContext();
    this.isPlaying = true;
    this.masterGain.gain.setTargetAtTime(this.volume * 0.45, this.ctx.currentTime, 0.25);
    this._scheduleNextNote();
    this._notify();
  }

  pause() {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.schedulerId) {
      clearTimeout(this.schedulerId);
      this.schedulerId = null;
    }

    if (this.mode === 'custom') {
      this.customAudio.pause();
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
    }
    this._notify();
  }

  toggle() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  setVolume(val01) {
    this.volume = Math.max(0, Math.min(1, val01));
    this.customAudio.volume = this.volume;
    if (this.ctx && this.masterGain && this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.45, this.ctx.currentTime, 0.08);
    }
  }

  setMode(mode) {
    const wasPlaying = this.isPlaying;
    if (wasPlaying) this.pause();
    this.mode = mode;
    if (wasPlaying) this.play();
    this._notify();
  }

  _openAudioDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open('minang_wedding_audio_db', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('audio')) {
          db.createObjectStore('audio');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async _saveCustomBlob(file, title) {
    try {
      const db = await this._openAudioDb();
      const buffer = await file.arrayBuffer();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('audio', 'readwrite');
        tx.objectStore('audio').put(
          { buffer, type: file.type || 'audio/mpeg', name: file.name, title },
          'custom_backsound'
        );
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch {
      return false;
    }
  }

  async getSavedCustomBlobRecord() {
    try {
      const db = await this._openAudioDb();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction('audio', 'readonly');
        const req = tx.objectStore('audio').get('custom_backsound');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return record;
    } catch {
      return null;
    }
  }

  async restoreSavedAudio(savedMode = 'synth', savedVolume = 0.65, serverAudioUrl = '', serverAudioTitle = '') {
    this.setVolume(savedVolume);

    // 1. Prefer server/static file URL when available (survives hard reload, clear cache, and other devices)
    if (serverAudioUrl) {
      if (this.customObjectUrl) {
        URL.revokeObjectURL(this.customObjectUrl);
        this.customObjectUrl = null;
      }
      this.customAudio.src = serverAudioUrl;
      this.customTrackTitle = serverAudioTitle || 'Audio Custom';
      this.mode = savedMode === 'custom' ? 'custom' : 'synth';
      this._notify();
      return { mode: this.mode, customTrackTitle: this.customTrackTitle };
    }

    // 2. Fallback to IndexedDB (for pure offline/static mode)
    try {
      const db = await this._openAudioDb();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction('audio', 'readonly');
        const req = tx.objectStore('audio').get('custom_backsound');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();

      if (record && record.buffer) {
        if (this.customObjectUrl) URL.revokeObjectURL(this.customObjectUrl);
        const blob = new Blob([record.buffer], { type: record.type || 'audio/mpeg' });
        this.customObjectUrl = URL.createObjectURL(blob);
        this.customAudio.src = this.customObjectUrl;
        this.customTrackTitle = record.title || record.name || 'Audio Custom';
        this.mode = savedMode === 'custom' ? 'custom' : 'synth';
      } else {
        this.mode = 'synth';
      }
    } catch {
      this.mode = 'synth';
    }
    this._notify();
    return { mode: this.mode, customTrackTitle: this.customTrackTitle };
  }

  async clearCustomAudio() {
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    this.customAudio.removeAttribute('src');
    this.customAudio.load();
    this.customTrackTitle = '';
    this.setMode('synth');
    try {
      const db = await this._openAudioDb();
      await new Promise((resolve) => {
        const tx = db.transaction('audio', 'readwrite');
        tx.objectStore('audio').delete('custom_backsound');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      // Ignore DB cleanup errors
    }
  }

  async loadCustomFile(file) {
    if (!file) return false;
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
    }
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
    this.customObjectUrl = URL.createObjectURL(file);
    this.customAudio.src = this.customObjectUrl;
    this.customTrackTitle = cleanTitle;
    const persisted = await this._saveCustomBlob(file, cleanTitle);
    this.setMode('custom');
    return persisted;
  }

  getTrackLabel() {
    if (this.mode === 'custom' && this.customTrackTitle) {
      return this.customTrackTitle;
    }
    return 'Alunan Minang • Talempong & Saluang';
  }

  _notify() {
    if (typeof this.onStateChange === 'function') {
      this.onStateChange({
        isPlaying: this.isPlaying,
        mode: this.mode,
        trackLabel: this.getTrackLabel(),
        customTrackTitle: this.customTrackTitle
      });
    }
  }
}
