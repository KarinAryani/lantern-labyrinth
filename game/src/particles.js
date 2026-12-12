// Tiny particle pool: ember sparkles, lantern motes, gate bursts and the
// trail of light the keeper leaves behind. Pure canvas, no assets.

export class Particles {
  constructor() {
    this.list = [];
  }
  spawn(x, y, { count = 10, color = '#ffb347', speed = 60, life = 0.7, size = 2.4, gravity = -14, spread = Math.PI * 2 } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * spread;
      const velocity = speed * (0.35 + Math.random() * 0.85);
      this.list.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        age: 0,
        life: life * (0.6 + Math.random() * 0.8),
        size: size * (0.6 + Math.random() * 0.9),
        color,
        gravity,
      });
    }
    if (this.list.length > 700) this.list.splice(0, this.list.length - 700);
  }
  burstAt(x, y, color) {
    this.spawn(x, y, { count: 42, color, speed: 150, life: 1.1, size: 3, gravity: 30 });
    this.spawn(x, y, { count: 18, color: '#fff3c4', speed: 80, life: 0.8, size: 2 });
  }
  trail(x, y) {
    this.spawn(x, y, { count: 1, color: '#ffcf87', speed: 9, life: 0.55, size: 2.2, gravity: -8 });
  }
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      const fade = 1 - p.age / p.life;
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Ambient dust motes drifting in the lantern light, seeded by time so a
// frozen screenshot still shows them mid-drift.
export function drawMotes(ctx, cx, cy, radius, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {
    const seed = i * 127.1;
    const angle = seed + time * (0.05 + (i % 5) * 0.012);
    const dist = radius * (0.15 + 0.8 * frac(Math.sin(seed) * 43758.5453));
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle * 1.3) * dist * 0.82 + Math.sin(time * 0.7 + seed) * 6;
    const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.4 + seed));
    ctx.globalAlpha = twinkle * 0.5;
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + (i % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function frac(n) {
  return n - Math.floor(n);
}
