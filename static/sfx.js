/* Synthesized 8-bit chiptune SFX using the Web Audio API (no external audio files). */

class RetroSFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, duration, { type = "square", gain = 0.08, delay = 0, slideTo = null } = {}) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, { gain = 0.1, delay = 0, cutoff = 1200 } = {}) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, now);

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.ctx.destination);
    src.start(now);
  }

  hover() {
    this._tone(520, 0.04, { type: "triangle", gain: 0.04 });
  }

  select() {
    this._tone(440, 0.06, { type: "square", gain: 0.06 });
    this._tone(660, 0.09, { type: "square", gain: 0.06, delay: 0.05 });
  }

  gearTick() {
    this._tone(360 + Math.random() * 140, 0.035, { type: "square", gain: 0.03 });
  }

  gearMatch() {
    this._tone(523.25, 0.07, { type: "square", gain: 0.06 });
    this._tone(659.25, 0.07, { type: "square", gain: 0.06, delay: 0.055 });
    this._tone(783.99, 0.14, { type: "square", gain: 0.07, delay: 0.11 });
  }

  stareDown(outcome) {
    if (outcome === "win") {
      this._tone(330, 0.12, { type: "sawtooth", gain: 0.06, slideTo: 660 });
      this._tone(660, 0.18, { type: "square", gain: 0.07, delay: 0.1 });
    } else if (outcome === "lose") {
      this._tone(392, 0.14, { type: "sawtooth", gain: 0.07, slideTo: 185 });
      this._tone(185, 0.22, { type: "sawtooth", gain: 0.07, delay: 0.12, slideTo: 120 });
    } else {
      this._tone(440, 0.1, { type: "triangle", gain: 0.06 });
      this._tone(440, 0.18, { type: "square", gain: 0.05, delay: 0.1 });
    }
  }

  attack(weaponName) {
    switch (weaponName) {
      case "sword":
        this._tone(700, 0.12, { type: "sawtooth", gain: 0.08, slideTo: 220 });
        this._noise(0.08, { gain: 0.07, cutoff: 2600 });
        break;
      case "bow":
        this._tone(900, 0.14, { type: "triangle", gain: 0.08, slideTo: 300 });
        this._noise(0.07, { gain: 0.05, cutoff: 3400 });
        break;
      case "magic wand":
        this._tone(380, 0.08, { type: "square", gain: 0.06, slideTo: 980 });
        this._tone(760, 0.18, { type: "triangle", gain: 0.07, delay: 0.06, slideTo: 1240 });
        break;
      case "lute":
        this._tone(523.25, 0.18, { type: "square", gain: 0.05 });
        this._tone(659.25, 0.18, { type: "square", gain: 0.05, delay: 0.04 });
        this._tone(783.99, 0.22, { type: "square", gain: 0.05, delay: 0.08 });
        break;
      case "dagger":
        this._noise(0.07, { gain: 0.08, cutoff: 3800 });
        this._noise(0.07, { gain: 0.08, delay: 0.07, cutoff: 3800 });
        this._tone(880, 0.09, { type: "sawtooth", gain: 0.05, slideTo: 310 });
        break;
      case "Crystal Ball":
        this._tone(300, 0.24, { type: "sine", gain: 0.09, slideTo: 880 });
        this._tone(600, 0.24, { type: "triangle", gain: 0.05, delay: 0.04, slideTo: 240 });
        break;
      case "Empty Handed":
        this._tone(240, 0.16, { type: "sawtooth", gain: 0.09, slideTo: 720 });
        this._tone(160, 0.12, { type: "square", gain: 0.08, delay: 0.11, slideTo: 90 });
        break;
      default:
        this._tone(500, 0.12, { type: "square", gain: 0.07, slideTo: 200 });
    }
  }

  armorDefend(armorName) {
    switch (armorName) {
      case "Suit of Armor":
        // Metallic shield clang!
        this._tone(1180, 0.14, { type: "square", gain: 0.06, slideTo: 860 });
        this._tone(1760, 0.09, { type: "triangle", gain: 0.05, delay: 0.02 });
        this._noise(0.06, { gain: 0.09, cutoff: 4200 });
        break;
      case "Leather Tunic":
        // Sturdy leather brace thud
        this._tone(210, 0.11, { type: "triangle", gain: 0.09, slideTo: 95 });
        this._noise(0.08, { gain: 0.07, cutoff: 650 });
        break;
      case "Magic Robes":
        // Crystalline arcane ward shimmer
        this._tone(660, 0.1, { type: "sine", gain: 0.06, slideTo: 1320 });
        this._tone(990, 0.12, { type: "triangle", gain: 0.05, delay: 0.04, slideTo: 1480 });
        break;
      case "Fine Clothes":
        // Dazzling sparkle arpeggio
        this._tone(783.99, 0.06, { type: "triangle", gain: 0.05 });
        this._tone(1046.5, 0.06, { type: "triangle", gain: 0.05, delay: 0.04 });
        this._tone(1318.5, 0.1, { type: "triangle", gain: 0.05, delay: 0.08 });
        break;
      case "Hooded Cloak":
        // Stealth shadow whoosh
        this._noise(0.14, { gain: 0.08, cutoff: 1800 });
        this._tone(420, 0.1, { type: "sine", gain: 0.04, slideTo: 180 });
        break;
      case "Clairvoyant Shawl":
        // Mystic resonant psi-hum
        this._tone(480, 0.18, { type: "sine", gain: 0.07, slideTo: 620 });
        this._tone(240, 0.18, { type: "triangle", gain: 0.05, slideTo: 310 });
        break;
      case "Nudity":
        // Comedic blinding censor sparkle-boing!
        this._tone(310, 0.11, { type: "square", gain: 0.06, slideTo: 760 });
        this._tone(1520, 0.09, { type: "triangle", gain: 0.05, delay: 0.05, slideTo: 1980 });
        break;
      default:
        this._tone(320, 0.08, { type: "triangle", gain: 0.05 });
    }
  }

  hit() {
    this._noise(0.14, { gain: 0.13, cutoff: 950 });
    this._tone(180, 0.13, { type: "square", gain: 0.09, slideTo: 65 });
  }

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone(n, i === 3 ? 0.34 : 0.11, {
        type: "square",
        gain: 0.065,
        delay: i * 0.09,
      });
    });
  }

  defeat() {
    const notes = [392, 349.23, 311.13, 233.08];
    notes.forEach((n, i) => {
      this._tone(n, i === 3 ? 0.38 : 0.13, {
        type: "sawtooth",
        gain: 0.06,
        delay: i * 0.11,
      });
    });
  }

  draw() {
    this._tone(392, 0.12, { type: "triangle", gain: 0.07 });
    this._tone(392, 0.12, { type: "triangle", gain: 0.07, delay: 0.14 });
    this._tone(440, 0.24, { type: "triangle", gain: 0.06, delay: 0.28 });
  }

  grailPick() {
    this._tone(587.33, 0.08, { type: "triangle", gain: 0.07 });
    this._tone(880, 0.14, { type: "triangle", gain: 0.07, delay: 0.06 });
  }

  grailReveal(outcome) {
    if (outcome === "win") {
      this.victory();
    } else if (outcome === "lose") {
      this.defeat();
    } else {
      this.draw();
    }
  }
}
