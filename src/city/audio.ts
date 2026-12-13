// A quiet evolving chord over filtered noise. All sources start on a user gesture.
export class Soundscape {
  private ctx?: AudioContext;
  private master?: GainNode;
  private weather?: GainNode;
  private notes: OscillatorNode[] = [];
  enabled = false;

  set(enabled: boolean) {
    if (!window.AudioContext) return;
    if (!this.ctx && enabled) {
      const c = this.ctx = new AudioContext();
      const out = this.master = c.createGain();
      out.gain.value = 0;
      out.connect(c.destination);
      for (let i = 0; i < 5; i++) {
        const pad = c.createOscillator();
        pad.type = i ? 'sine' : 'triangle';
        const volume = c.createGain();
        volume.gain.value = 0.045 / (i + 1);
        const lfo = c.createOscillator();
        lfo.frequency.value = 0.043 + i * 0.012;
        const depth = c.createGain();
        depth.gain.value = volume.gain.value * 0.8;
        lfo.connect(depth).connect(volume.gain);
        pad.connect(volume).connect(out);
        lfo.start(); pad.start();
        this.notes.push(pad);
      }
      const wind = c.createBufferSource();
      wind.buffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const data = wind.buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
      const filter = c.createBiquadFilter();
      filter.frequency.value = 1800;
      this.weather = c.createGain();
      this.weather.gain.value = 0;
      wind.connect(filter).connect(this.weather).connect(out);
      wind.loop = true;
      wind.start();
    }
    this.enabled = enabled;
    if (enabled) void this.ctx?.resume();
    this.master?.gain.setTargetAtTime(+enabled, this.ctx!.currentTime, 0.1);
  }

  ambience(era: number, rain: boolean, walking: boolean) {
    if (!this.ctx || !this.enabled) return;
    const f = [55, 65.406, 49, 73.416, 55][era];
    const chord = [1, 2.003, 3, era === 4 ? 5 : 4.75, 9];
    this.notes.forEach((osc, i) => osc.frequency.setTargetAtTime(f * chord[i], this.ctx!.currentTime, 0.1));
    this.weather!.gain.setTargetAtTime(rain ? (walking ? 0.065 : 0.026) : 0.008, this.ctx.currentTime, 0.3);
  }

  cue(kind: 'good' | 'warn' | 'click' | 'radio') {
    const c = this.ctx;
    if (!c || !this.enabled) return;
    const tones = kind === 'radio' ? [523, 784, 1046, 659] : kind === 'good' ? [440, 659, 880] : kind === 'warn' ? [330, 247] : [740];
    tones.forEach((hz, i) => {
      const osc = c.createOscillator(), env = c.createGain();
      const t = c.currentTime + i * 0.1;
      osc.frequency.value = hz;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.04, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'click' ? 0.13 : 0.9));
      osc.connect(env).connect(this.master!);
      osc.start(t); osc.stop(t + 1);
    });
  }

  visibility(hidden: boolean) {
    if (hidden) void this.ctx?.suspend();
    else if (this.enabled) void this.ctx?.resume();
  }
}
