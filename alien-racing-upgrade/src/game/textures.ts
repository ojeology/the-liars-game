import * as THREE from "three";

/** All textures are generated procedurally on canvas: original, license-free and tiny. */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("2D canvas context unavailable");
  return [c, g];
}

function toTexture(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

export function makeRoadTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = "#4a5058";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1100; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.13)";
    g.fillRect(x, y, 2, 2);
  }
  // cream edge lines with a thin orange companion line
  g.fillStyle = "#f6efe0";
  g.fillRect(10, 0, 14, 256);
  g.fillRect(232, 0, 14, 256);
  g.fillStyle = "#ff7a1a";
  g.fillRect(26, 0, 4, 256);
  g.fillRect(226, 0, 4, 256);
  // dashed centre line
  g.fillStyle = "#ffb347";
  g.fillRect(124, 0, 8, 118);
  return toTexture(c, true);
}

export function makeCheckerTexture(n = 10): THREE.CanvasTexture {
  const size = 256;
  const [c, g] = makeCanvas(size, size);
  const cell = size / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? "#f6efe0" : "#1d2528";
      g.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  return toTexture(c);
}

export function makeSkyTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(4, 512);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#17867c");
  grad.addColorStop(0.45, "#6ccbb8");
  grad.addColorStop(0.8, "#cfe6c3");
  grad.addColorStop(1, "#f1e3b4");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  return toTexture(c);
}

export function makeGroundTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = "#7a9a44";
  g.fillRect(0, 0, 128, 128);
  const tones = ["#6b8a3a", "#8aa850", "#a7c45a", "#5f7d36"];
  for (let i = 0; i < 500; i++) {
    g.fillStyle = tones[i % tones.length];
    g.globalAlpha = 0.35;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 5, 2 + Math.random() * 3);
  }
  g.globalAlpha = 1;
  return toTexture(c, true);
}

export function makePlanetTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 64);
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "#e8467c");
  grad.addColorStop(0.25, "#f3a6c0");
  grad.addColorStop(0.5, "#f6efe0");
  grad.addColorStop(0.72, "#ff8c42");
  grad.addColorStop(1, "#d94b6b");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = toTexture(c, true);
  return t;
}

export function makeShadowTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return toTexture(c);
}

/** Soft round sprite for particles (sparks, nitro puffs, dust). */
export function makeSparkTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return toTexture(c);
}

export function makeBannerTexture(text: string): THREE.CanvasTexture {
  const [c, g] = makeCanvas(1024, 160);
  g.fillStyle = "#1d2528";
  g.fillRect(0, 0, 1024, 160);
  g.fillStyle = "#ff7a1a";
  g.fillRect(0, 0, 1024, 14);
  g.fillRect(0, 146, 1024, 14);
  g.fillStyle = "#f6efe0";
  g.font = "italic 900 92px 'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 512, 84);
  return toTexture(c);
}
