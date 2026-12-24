// The pointer: a bright dot for showing things, with a trace that fades by itself.
// Nothing of it goes onto the page, into the lesson or into undo.
export class Pointer {
  constructor() { this.trace = []; this.at = null; }
  // down: the pen touches the board, so the dot leaves a trace.
  move(point, down, starts) { this.at = point; if (down) this.trace.push({p: point, time: performance.now(), starts}); }
  hide() { this.at = null; }
  stop() { this.trace = []; this.at = null; }
  // Gives true while there is still something fading.
  draw(ctx, z, {colour, seconds}, down) {
    const now = performance.now(), life = seconds * 1000, thick = 7 / z;
    let i = 0; while (i < this.trace.length && now - this.trace[i].time > life) i++;
    if (i) { this.trace.splice(0, i); if (this.trace[0]) this.trace[0] = {...this.trace[0], starts: true}; }
    ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = colour;
    this.trace.forEach(({p, time, starts}, k) => {
      if (starts) return;
      // Full at first, then thinner and thinner until it is gone.
      ctx.lineWidth = Math.max(0.3 / z, thick * Math.min(1, 1.6 * (1 - (now - time) / life)));
      ctx.beginPath(); ctx.moveTo(...this.trace[k - 1].p); ctx.lineTo(...p); ctx.stroke();
    });
    if (this.at) {
      ctx.beginPath(); ctx.arc(...this.at, (down ? 7 : 6) / z, 0, 7); ctx.fill(); ctx.lineWidth = 2 / z; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.beginPath(); ctx.arc(...this.at, (down ? 8.5 : 7.5) / z, 0, 7); ctx.lineWidth = 1 / z; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
    }
    ctx.restore();
    return this.trace.length > 0;
  }
}
