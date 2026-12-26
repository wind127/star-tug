// A short original pentatonic round with plucked bass and glassy bell responses.
const riffs = [
  [0, 2, 4, 7, 9, 7, 4, 2],
  [0, 4, 7, 12, 9, 7, 4, 2],
  [-3, 0, 4, 7, 9, 12, 9, 7],
  [-5, 2, 5, 9, 7, 5, 2, -1],
]
const base = [0, -5, -3, -5]
export class Chimes {
  enabled = true
  next = 0
  init() {
    if (!this.enabled) return
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.vol = this.ctx.createGain()
        this.vol.gain.value = 0.45
        this.vol.connect(this.ctx.destination)
      }
      this.ctx.resume().catch(() => {})
    } catch {}
  }
  toggle() {
    this.enabled = !this.enabled
    if (this.enabled) this.init()
    if (this.ctx) this.vol.gain.setTargetAtTime(this.enabled ? 0.45 : 0, this.ctx.currentTime, 0.02)
    if (this.enabled) this.signal('pickup', 2)
  }
  note(n, at, length, volume = 0.11, type = 'sine', bend = 0) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return
    const ctx = this.ctx,
      start = ctx.currentTime + at,
      freq = 293.66 * 2 ** (n / 12)
    const osc = ctx.createOscillator(),
      g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    if (bend) osc.frequency.exponentialRampToValueAtTime(freq * 2 ** (bend / 12), start + length * 0.84)
    g.gain.setValueAtTime(0.0001, start)
    g.gain.exponentialRampToValueAtTime(volume, start + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, start + length)
    osc.connect(g)
    g.connect(this.vol)
    osc.start(start)
    osc.stop(start + length + 0.02)
  }
  music(time, fast) {
    if (!this.ctx || !this.enabled || time < this.next) return
    const step = this.step || 0,
      measure = (step >> 3) % 4,
      i = step % 8
    if (i % 2 === 0) this.note(base[measure] - 12 + (i === 4 ? 7 : 0), 0, 0.44, 0.092, 'triangle')
    if (i % 4 !== 3 || fast) this.note(riffs[measure][i] + (i === 6 ? 12 : 0), 0.03, 0.24, 0.06)
    if (i === 2 || i === 6) this.note(16, 0, 0.075, 0.032, 'triangle', -17)
    this.step = step + 1
    this.next = time + (fast ? 0.1875 : 0.245)
  }
  signal(type, n = 0) {
    switch (type) {
      case 'pickup':
        this.note(12 + [0, 2, 4, 7, 9, 12][n % 6], 0, 0.33, 0.2, 'sine', 2)
        this.note(26, 0.048, 0.14, 0.08)
        break
      case 'miss':
      case 'bite':
        this.note(-2, 0, 0.36, 0.22, 'triangle', -14)
        this.note(-6, 0.1, 0.36, 0.23, 'triangle', -12)
        break
      case 'dash':
        this.note(-8, 0, 0.31, 0.17, 'triangle', 28)
        break
      case 'ring':
        this.note(7 * n, 0, 0.32, 0.18)
        this.note(7 * n + 7, 0.08, 0.36, 0.15)
        break
      case 'finish':
        ;[12, 16, 19, 24, 28].forEach((k, i) => this.note(k, i * 0.065, 0.55, 0.18))
        break
      case 'breakEddy':
        this.note(-5, 0, 0.27, 0.21, 'triangle', 24)
        this.note(19, 0.14, 0.45, 0.19)
        break
      case 'cast':
        if (n % 2 === 0) {
          this.note(-12, 0, 0.46, 0.22, 'triangle', 4)
          this.note(-10, 0.18, 0.5, 0.19, 'triangle', -4)
        } else {
          this.note(12, 0, 0.36, 0.14)
          this.note(19, 0.09, 0.36, 0.12)
        }
        break
      case 'end':
      case 'goal':
      case 'bank':
      case 'double':
      case 'parry':
      case 'start':
      case 'block': {
        const notes =
          type === 'end' && n < 30
            ? [7, 4, 2, 0, -5]
            : type === 'parry'
              ? [14, 19, 24]
              : type === 'goal' || type === 'end'
                ? [0, 4, 7, 12, 7, 12, 16, 19, 24]
                : [0, 7, 12, 16]
        notes.forEach((k, i) => this.note(k, i * 0.076, 0.51, 0.155, 'triangle'))
      }
    }
  }
}
