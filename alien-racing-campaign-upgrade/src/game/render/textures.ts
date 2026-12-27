import * as THREE from 'three';

/**
 * Procedural textures generated on a canvas at runtime.
 * This keeps the project free of image files and their licences.
 */
export function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

/** Soft radial dot used for particles (smoke, exhaust flames, sparks). */
export function makeGlowDotTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Mottled alien-grass texture for the ground plane. */
export function makeGroundTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3fd08a';
    ctx.fillRect(0, 0, w, h);
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const blots = ['#2aa86e', '#58e39e', '#2fbf84', '#7bf0b0', '#1f8f63'];
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = blots[i % blots.length];
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 4 + rnd() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(18,92,58,0.35)' : 'rgba(190,255,215,0.28)';
      ctx.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  });
}

/** Chequered start/finish line texture (8 x 2 cells). */
export function makeCheckerTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 64, (ctx, w, h) => {
    const cols = 8;
    const rows = 2;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#fff4ff' : '#120524';
        ctx.fillRect(c * cw, r * ch, cw, ch);
      }
    }
  });
}

/** Text banner texture (used on the start gate). */
export function makeBannerTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  return makeCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = '900 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
}

/** Animated futuristic neon speed boost pad texture. */
export function makeBoostPadTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    // Dark metallic chassis
    ctx.fillStyle = '#100522';
    ctx.fillRect(0, 0, w, h);

    // Glowing cyan/lime borders
    ctx.strokeStyle = '#2de2e6';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // 3 forward glowing neon chevrons
    const chevrons = [60, 128, 196];
    for (const cy of chevrons) {
      ctx.beginPath();
      ctx.moveTo(35, cy + 32);
      ctx.lineTo(w / 2, cy - 25);
      ctx.lineTo(w - 35, cy + 32);
      ctx.lineWidth = 18;
      ctx.strokeStyle = '#b6ff3b';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#2de2e6';
      ctx.shadowBlur = 18;
      ctx.stroke();

      // Inner highlight
      ctx.beginPath();
      ctx.moveTo(35, cy + 32);
      ctx.lineTo(w / 2, cy - 25);
      ctx.lineTo(w - 35, cy + 32);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  });
}

/** Radial lava pool: bright centre, glowing cracks, dark crust plates towards the rim. */
export function makeLavaTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#ffe066');
    g.addColorStop(0.35, '#ff9e2c');
    g.addColorStop(0.7, '#f25c05');
    g.addColorStop(1, '#8f2d05');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    let seed = 4242;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 80; i++) {
      const ang = rnd() * Math.PI * 2, d = Math.pow(rnd(), 0.55) * w * 0.5;
      const x = w / 2 + Math.cos(ang) * d, y = h / 2 + Math.sin(ang) * d;
      const r = 5 + rnd() * 20 * (0.35 + d / (w * 0.5));
      ctx.fillStyle = rnd() < 0.5 ? '#3a1406' : '#571f08';
      ctx.globalAlpha = 0.5 + rnd() * 0.45;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.5 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      let x = rnd() * w, y = rnd() * h;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 72; y += (rnd() - 0.5) * 72; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}
