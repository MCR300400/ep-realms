class RetroSfx {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  slash(): void {
    this.tone(420, 140, 0.09, 'sawtooth', 0.06);
  }

  bow(): void {
    this.tone(680, 280, 0.08, 'triangle', 0.06);
  }

  scythe(): void {
    this.tone(280, 95, 0.14, 'sawtooth', 0.08);
  }

  hit(crit = false): void {
    if (crit) {
      this.tone(620, 980, 0.07, 'square', 0.08);
      this.tone(980, 420, 0.09, 'square', 0.07, 0.05);
    } else {
      this.tone(190, 90, 0.07, 'square', 0.06);
    }
  }

  playerHurt(): void {
    this.tone(170, 65, 0.14, 'sawtooth', 0.09);
  }

  dash(): void {
    this.tone(300, 560, 0.09, 'triangle', 0.05);
  }

  skill(): void {
    this.tone(320, 720, 0.14, 'sawtooth', 0.08);
    this.tone(520, 1040, 0.18, 'square', 0.07, 0.08);
  }

  heal(): void {
    this.tone(440, 554, 0.1, 'triangle', 0.07);
    this.tone(554, 659, 0.12, 'triangle', 0.07, 0.09);
  }

  loot(highRarity = false): void {
    if (highRarity) {
      this.tone(523, 523, 0.09, 'square', 0.07, 0);
      this.tone(659, 659, 0.09, 'square', 0.07, 0.08);
      this.tone(784, 784, 0.1, 'square', 0.07, 0.16);
      this.tone(1046, 1046, 0.22, 'square', 0.08, 0.24);
    } else {
      this.tone(587, 880, 0.1, 'triangle', 0.06);
    }
  }

  levelUp(): void {
    [440, 554, 659, 880].forEach((n, i) => {
      this.tone(n, n, 0.12, 'square', 0.07, i * 0.08);
    });
  }

  prestige(): void {
    [392, 523, 659, 784, 1046, 1318].forEach((n, i) => {
      this.tone(n, n * 1.01, 0.16, 'triangle', 0.09, i * 0.09);
    });
  }

  victory(): void {
    [523, 659, 784, 659, 1046].forEach((n, i) => {
      this.tone(n, n, 0.14, 'square', 0.08, i * 0.1);
    });
  }
}

export const sfx = new RetroSfx();
