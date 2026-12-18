'use strict';
/* Deterministic level engine used by the game and solver.
   All times exposed by this module are integer ticks at 240 Hz. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerfectDropPhysics = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  const HZ = 240, DT = 1 / HZ;
  const mod = (a, b) => ((a % b) + b) % b;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const wrap = (x, width) => mod(x, width);
  function birdAt(bird, tick, width) {
    const t = tick * DT, path = bird.path || {};
    let x = bird.x + (bird.speed || 0) * t;
    let y = bird.y;
    if (path.kind === 'sine') {
      x += (path.xAmplitude || 0) * Math.sin(2 * Math.PI * t / path.period + (path.phase || 0));
      y += (path.yAmplitude || 0) * Math.sin(2 * Math.PI * t / path.period + (path.phase || 0));
    } else if (path.kind === 'pingpong') {
      const p = mod(t / path.period + (path.phase || 0), 1);
      x = path.min + (path.max - path.min) * (1 - Math.abs(2 * p - 1));
      y += (path.yAmplitude || 0) * Math.sin(2 * Math.PI * p);
    }
    const dive = bird.dive;
    const submerged = !!dive && mod(t + (dive.phase || 0), dive.period) < dive.duration;
    return { x: wrap(x, width), y, submerged };
  }
  function create(config) {
    return { tick: 0, stones: config.stones, hits: config.birds.map(() => false),
      stone: null, status: 'waiting', events: [], used: 0 };
  }
  function drop(config, state) {
    if (state.status !== 'waiting' || state.stones <= 0) return false;
    state.stones--; state.used++;
    state.stone = { x: config.dropX, y: config.dropY, vx: 0, vy: 0, bounces: [] };
    state.status = 'falling';
    state.events.push({ type: 'drop', tick: state.tick });
    return true;
  }
  function segmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, n = dx * dx + dy * dy;
    const u = n ? clamp(((px - x1) * dx + (py - y1) * dy) / n, 0, 1) : 0;
    return Math.hypot(px - (x1 + u * dx), py - (y1 + u * dy));
  }
  function circleBox(x, y, radius, bx, by, halfW, halfH) {
    const dx = Math.max(Math.abs(x - bx) - halfW, 0);
    const dy = Math.max(Math.abs(y - by) - halfH, 0);
    return dx * dx + dy * dy <= radius * radius;
  }
  function step(config, state) {
    if (state.status === 'won' || state.status === 'failed') return state;
    state.tick++;
    if (state.status !== 'falling') return state;
    const s = state.stone, t = state.tick * DT;
    const wind = config.wind || {};
    const acceleration = (wind.base || 0) + (wind.amplitude || 0) * Math.sin(2 * Math.PI * t / (wind.period || 1) + (wind.phase || 0));
    s.vx += acceleration * DT;
    s.vy += config.gravity * DT;
    s.x += s.vx * DT; s.y += s.vy * DT;
    for (let i = 0; i < (config.planks || []).length; i++) {
      const p = config.planks[i];
      if (s.bounces.includes(i)) continue;
      if (segmentDistance(s.x, s.y, p.x1, p.y1, p.x2, p.y2) <= config.radius) {
        let nx = -(p.y2 - p.y1), ny = p.x2 - p.x1;
        const len = Math.hypot(nx, ny);
        if (!len) continue;
        nx /= len; ny /= len;
        const dot = s.vx * nx + s.vy * ny;
        if (dot > 0) { nx = -nx; ny = -ny; }
        const normalSpeed = s.vx * nx + s.vy * ny;
        const restitution = p.restitution == null ? 0.75 : p.restitution;
        s.vx -= (1 + restitution) * normalSpeed * nx;
        s.vy -= (1 + restitution) * normalSpeed * ny;
        s.bounces.push(i);
        state.events.push({ type: 'bounce', plank: i, tick: state.tick });
      }
    }
    for (let i = 0; i < config.birds.length; i++) {
      const b = config.birds[i], pos = birdAt(b, state.tick, config.width);
      if (state.hits[i] || pos.submerged) continue;
      if (circleBox(s.x, s.y, config.radius, pos.x, pos.y, b.halfW || 13, b.halfH || 10)) {
        if (b.protected) {
          state.status = 'failed'; state.stone = null;
          state.events.push({ type: 'protected', bird: i, tick: state.tick });
          return state;
        }
        state.hits[i] = true;
        state.events.push({ type: 'hit', bird: i, tick: state.tick });
      }
    }
    const allTargets = config.birds.every((b, i) => b.protected || state.hits[i]);
    const exited = s.y > config.height + config.radius || s.x < -config.radius * 2 || s.x > config.width + config.radius * 2;
    // A protected bird can still be struck below the last target, so the drop
    // must finish before awarding a win whenever any protected birds exist.
    if (allTargets && (exited || !config.birds.some(b => b.protected))) {
      state.status = 'won'; state.stone = null;
      state.events.push({ type: 'win', tick: state.tick });
    } else if (exited) {
      state.stone = null;
      state.status = state.stones ? 'waiting' : 'failed';
      state.events.push({ type: state.stones ? 'ready' : 'out-of-stones', tick: state.tick });
    }
    return state;
  }
  function advance(config, state, ticks) {
    if (!Number.isInteger(ticks) || ticks < 0) throw Error('Tick count must be a non-negative integer');
    if (state.status === 'waiting') { state.tick += ticks; return state; }
    for (let i = 0; i < ticks; i++) step(config, state);
    return state;
  }
  return { HZ, DT, birdAt, create, drop, step, advance };
});
