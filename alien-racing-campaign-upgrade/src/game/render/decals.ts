import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvasTexture } from './textures';

/**
 * Procedural racing livery decals. One 512x512 atlas per livery holds a hood crest, a sidepod
 * number/sponsor strip and a rear-wing sponsor strip; the three decal planes are merged into a
 * single lit, reflective mesh so a full livery costs one draw call per kart.
 */

export interface LiveryOptions {
  number: string;
  /** CSS colours. */
  accent: string;
  dark: string;
  teamName: string;
  boss: boolean;
}

const atlasCache = new Map<string, THREE.CanvasTexture>();

function chevrons(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, count: number, color: string): void {
  c.fillStyle = color;
  const step = w / count;
  for (let i = 0; i < count; i++) {
    const a = x + i * step;
    c.beginPath();
    c.moveTo(a, y);
    c.lineTo(a + step * 0.42, y);
    c.lineTo(a + step * 0.78, y + h / 2);
    c.lineTo(a + step * 0.42, y + h);
    c.lineTo(a, y + h);
    c.lineTo(a + step * 0.36, y + h / 2);
    c.closePath();
    c.fill();
  }
}

function outlinedText(c: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, fill: string, stroke: string, maxW?: number): void {
  c.font = font;
  c.lineJoin = 'round';
  c.lineWidth = 7;
  c.strokeStyle = stroke;
  c.strokeText(text, x, y, maxW);
  c.fillStyle = fill;
  c.fillText(text, x, y, maxW);
}

export function liveryAtlas(o: LiveryOptions): THREE.CanvasTexture {
  const key = `${o.number}|${o.accent}|${o.dark}|${o.teamName}|${o.boss ? 1 : 0}`;
  const hit = atlasCache.get(key);
  if (hit) return hit;
  const tex = makeCanvasTexture(512, 512, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.textAlign = 'center';
    c.textBaseline = 'middle';

    // ---- Region A (0,0)-(256,256): hood crest --------------------------------
    c.save();
    c.translate(128, 128);
    c.beginPath(); c.arc(0, 0, 104, 0, Math.PI * 2);
    c.fillStyle = o.dark; c.fill();
    c.lineWidth = 11; c.strokeStyle = o.accent; c.stroke();
    c.beginPath(); c.arc(0, 0, 86, 0, Math.PI * 2);
    c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke();
    // Speed wings
    c.fillStyle = o.accent;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 20, 8); c.lineTo(s * 92, -26); c.lineTo(s * 78, 0); c.lineTo(s * 92, 26); c.closePath(); c.fill();
    }
    outlinedText(c, o.number || 'V', 0, -4, 'italic 900 92px sans-serif', '#ffffff', o.dark);
    c.fillStyle = '#ffffff';
    c.font = '900 20px sans-serif';
    c.fillText(o.teamName, 0, 58, 170);
    c.restore();

    // ---- Region D (256,0)-(512,256): small team emblem + hazard chevrons -------
    c.save();
    c.translate(384, 128);
    chevrons(c, -110, -22, 220, 44, 5, o.accent);
    outlinedText(c, 'ALIEN RACING', 0, 54, 'italic 900 34px sans-serif', '#ffffff', o.dark, 220);
    c.restore();

    // ---- Region B (0,256)-(512,384): sidepod number + sponsor strip ------------
    c.save();
    c.translate(0, 256);
    // Number box
    c.fillStyle = o.dark;
    c.beginPath();
    c.moveTo(8, 10); c.lineTo(150, 10); c.lineTo(128, 118); c.lineTo(8, 118); c.closePath(); c.fill();
    c.fillStyle = o.accent; c.fillRect(8, 10, 10, 108);
    outlinedText(c, o.number || '', 76, 66, 'italic 900 84px sans-serif', '#ffffff', o.dark, 110);
    // Sponsor marks
    outlinedText(c, 'NEBULA GP', 268, 42, 'italic 900 46px sans-serif', '#ffffff', o.dark, 230);
    outlinedText(c, 'VOLT CORE', 262, 92, 'italic 900 30px sans-serif', o.accent, o.dark, 200);
    chevrons(c, 390, 24, 112, 80, 3, o.accent);
    c.restore();

    // ---- Region C (0,384)-(512,512): rear-wing sponsor banner -----------------
    c.save();
    c.translate(0, 384);
    c.fillStyle = 'rgba(8,10,20,0.55)';
    c.fillRect(6, 14, 500, 100);
    c.fillStyle = o.accent; c.fillRect(6, 14, 500, 7); c.fillRect(6, 107, 500, 7);
    outlinedText(c, o.boss ? 'R0-Z1K  ·  CHAMPION' : 'NEBULA GP', 256, 66, 'italic 900 64px sans-serif', '#ffffff', o.dark, 470);
    c.restore();
  });
  tex.anisotropy = 8;
  atlasCache.set(key, tex);
  return tex;
}

/** Atlas region → UV rectangle (canvas y grows downwards, texture v grows upwards). */
function region(x0: number, y0: number, x1: number, y1: number): [number, number, number, number] {
  return [x0 / 512, 1 - y1 / 512, x1 / 512, 1 - y0 / 512];
}

function plane(w: number, h: number, r: [number, number, number, number]): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const [u0, v0, u1, v1] = r;
  // PlaneGeometry uv order: (0,1) (1,1) (0,0) (1,0)
  uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
  return g;
}

/**
 * Builds the merged decal mesh for a kart body (body-frame coordinates, +Z = nose).
 * Decals that are read from the chase camera (hood, wing top) are mirrored so the text reads
 * correctly from behind.
 */
export function buildKartDecals(atlas: THREE.Texture, wingWidth: number, isBoss: boolean): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];

  // Hood crest: lies on the nose top, read from behind.
  const hood = plane(0.44, 0.44, region(0, 0, 256, 256));
  hood.rotateZ(Math.PI);
  hood.rotateX(-Math.PI / 2 + 0.06);
  hood.translate(0, 0.878, 1.02);
  parts.push(hood);

  // Sidepod strips on both outer faces.
  for (const side of [-1, 1]) {
    const strip = plane(0.98, 0.245, region(0, 256, 512, 384));
    strip.rotateY(side * Math.PI / 2);
    strip.translate(side * 1.247, 0.6, -0.14);
    parts.push(strip);
    // Small emblem on the airbox fin behind the driver.
    const emblem = plane(0.42, 0.21, region(256, 0, 512, 256));
    emblem.rotateY(side * Math.PI / 2);
    emblem.translate(side * 0.147, 1.36, -1.06);
    parts.push(emblem);
  }

  // Rear wing top banner, read from behind.
  const wing = plane(wingWidth * 0.86, 0.34, region(0, 384, 512, 512));
  wing.rotateZ(Math.PI);
  wing.rotateX(-Math.PI / 2 + 0.14);
  wing.translate(0, 1.492, -1.775);
  parts.push(wing);

  const geo = mergeGeometries(parts);
  const mat = new THREE.MeshStandardMaterial({
    map: atlas,
    transparent: true,
    alphaTest: 0.06,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    roughness: isBoss ? 0.3 : 0.26,
    metalness: isBoss ? 0.55 : 0.3,
    envMapIntensity: 1.1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'livery-decals';
  mesh.castShadow = false;
  mesh.renderOrder = 1;
  return mesh;
}
