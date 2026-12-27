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
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 4 + rnd() * 18, 0, Math.PI * 2);
      ctx.fill();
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
