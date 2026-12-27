import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GateState } from './powerGate';
import { MineState } from './pulseMine';
import { makeCanvasTexture, makeGlowDotTexture } from '../render/textures';

/**
 * Original 3D models and pooled effects for PowerGates, Plasma Shield, Volt Surge and
 * Pulse Mines. Nothing uses real-time point lights or shadows on its own; emissive
 * materials and additive decals give the glow at mobile-friendly cost.
 */

/** Hexagonal lattice texture used for energy curtains and shields. */
let hexTex: THREE.CanvasTexture | null = null;
function getHexTexture(): THREE.CanvasTexture {
  if (hexTex) return hexTex;
  hexTex = makeCanvasTexture(256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const r = 24;
    c.strokeStyle = 'rgba(255,255,255,0.92)';
    c.lineWidth = 2.5;
    for (let row = -1; row < 10; row++) {
      for (let col = -1; col < 10; col++) {
        const cx = col * r * 1.5;
        const cy = row * r * Math.sqrt(3) + (col % 2 ? (r * Math.sqrt(3)) / 2 : 0);
        c.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const x = cx + Math.cos(a) * r * 0.92, y = cy + Math.sin(a) * r * 0.92;
          if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.closePath();
        c.stroke();
      }
    }
  });
  hexTex.wrapS = hexTex.wrapT = THREE.RepeatWrapping;
  return hexTex;
}

let ringGlowTex: THREE.CanvasTexture | null = null;
function getShockRingTexture(): THREE.CanvasTexture {
  if (ringGlowTex) return ringGlowTex;
  ringGlowTex = makeCanvasTexture(256, 256, (c, w, h) => {
    const cx = w / 2, cy = h / 2;
    const g = c.createRadialGradient(cx, cy, w * 0.25, cx, cy, w * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.8, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  return ringGlowTex;
}

let mineWarnTex: THREE.CanvasTexture | null = null;
function getMineWarningTexture(): THREE.CanvasTexture {
  if (mineWarnTex) return mineWarnTex;
  mineWarnTex = makeCanvasTexture(256, 256, (c, w) => {
    const cx = w / 2, cy = w / 2;
    c.translate(cx, cy);
    // Outer dashed hazard ring
    c.strokeStyle = '#ff2a3c';
    c.lineWidth = 16;
    c.setLineDash([28, 18]);
    c.beginPath();
    c.arc(0, 0, 104, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = 'rgba(255,120,80,0.9)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, 84, 0, Math.PI * 2);
    c.stroke();
  });
  return mineWarnTex;
}

function bannerTexture(category: 'green' | 'red'): THREE.CanvasTexture {
  return makeCanvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = category === 'green' ? '#062c16' : '#380812';
    c.fillRect(0, 0, w, h);
    const col = category === 'green' ? '#4dff88' : '#ff4054';
    c.strokeStyle = col;
    c.lineWidth = 8;
    c.strokeRect(6, 6, w - 12, h - 12);
    // Left icon: shield for green, jagged bolt/claw for red
    if (category === 'green') {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(56, 22); c.lineTo(94, 34); c.lineTo(92, 66); c.quadraticCurveTo(84, 96, 56, 108);
      c.quadraticCurveTo(28, 96, 20, 66); c.lineTo(18, 34); c.closePath();
      c.fill();
      c.strokeStyle = '#063515'; c.lineWidth = 7; c.beginPath(); c.moveTo(40, 60); c.lineTo(51, 73); c.lineTo(76, 44); c.stroke();
      // Right icon: lightning bolt
      c.fillStyle = '#d8ff62';
      c.beginPath(); c.moveTo(w - 70, 18); c.lineTo(w - 110, 70); c.lineTo(w - 86, 70); c.lineTo(w - 98, 110); c.lineTo(w - 52, 54); c.lineTo(w - 76, 54); c.closePath(); c.fill();
    } else {
      // Red: aggressive twin strike chevrons
      c.fillStyle = col;
      for (const ox of [26, 56]) {
        c.beginPath(); c.moveTo(ox, 28); c.lineTo(ox + 24, 28); c.lineTo(ox + 48, 64); c.lineTo(ox + 24, 100); c.lineTo(ox, 100); c.lineTo(ox + 24, 64); c.closePath(); c.fill();
      }
    }
    c.fillStyle = '#ffffff';
    c.font = 'italic 900 54px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(category === 'green' ? 'POWERGATE' : 'ATTACK', w * 0.5, h * 0.53, w * 0.56);
  });
}

/** Merges a list of [geometry, transform, colour] parts into a single vertex-coloured geometry. */
function mergeColored(parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4; color: number }>): THREE.BufferGeometry {
  const out: THREE.BufferGeometry[] = [];
  const col = new THREE.Color();
  for (const p of parts) {
    const g = (p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()).applyMatrix4(p.matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    col.setHex(p.color);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    out.push(g);
  }
  return mergeGeometries(out);
}

function mtx(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

/** A reusable Pulse Mine mesh for props in Zarnok's hand too (compact single group). */
export function buildHandMineProp(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 8), new THREE.MeshLambertMaterial({ color: 0x2a1446 }));
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2b3a }));
  core.position.y = 0.06;
  g.add(base, core);
  return g;
}

export interface GateVisual {
  group: THREE.Group;
  update(gate: GateState, time: number, cooldownNumber: number, cooldownFraction: number): void;
  dispose(): void;
}

export function createGateVisual(gate: GateState): GateVisual {
  const green = gate.spec.category === 'green';
  const mainHex = green ? 0x2bff6b : 0xff2438;
  const accentHex = green ? 0xb6ff3b : 0xff7a1f;
  const r = gate.spec.halfWidth;
  const legH = 2.3;
  const archR = r + 0.55;
  const archY = legH;

  const group = new THREE.Group();
  group.name = `powergate-${gate.spec.id}`;
  group.position.set(gate.x, gate.y, gate.z);
  group.rotation.y = gate.heading;

  // Static alien-tech chassis merged into ONE draw call.
  const parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4; color: number }> = [];
  const darkMetal = 0x24153d, midMetal = 0x4b2f7a, silver = 0xb8aee0;
  for (const s of [-1, 1]) {
    const lx = s * (r + 0.62);
    parts.push(
      { geo: new THREE.BoxGeometry(1.7, 0.5, 1.9), matrix: mtx(lx, 0.25, 0), color: darkMetal },
      { geo: new THREE.CylinderGeometry(0.42, 0.68, legH + 0.5, 8), matrix: mtx(lx, 0.5 + (legH + 0.5) / 2 - 0.2, 0), color: midMetal },
      { geo: new THREE.CylinderGeometry(0.48, 0.5, 0.24, 8), matrix: mtx(lx, legH - 0.05, 0), color: silver },
      { geo: new THREE.BoxGeometry(0.28, 2.2, 0.5), matrix: mtx(lx - s * 0.45, 1.7, 0), color: accentHex },
    );
  }
  // Segmented arch segments following the torus curve.
  const segCount = 13;
  for (let i = 0; i < segCount; i++) {
    const a = ((i + 0.5) / segCount) * Math.PI;
    const sx = Math.cos(a) * (r + 0.62), sy = archY + Math.sin(a) * archR;
    parts.push({ geo: new THREE.BoxGeometry(1.0, 1.05, 1.05), matrix: mtx(sx, sy, 0, 0, 0, a + Math.PI / 2), color: i % 2 ? darkMetal : midMetal });
  }
  const bodyMesh = new THREE.Mesh(mergeColored(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(bodyMesh);

  // Glowing main arch tube (illuminates strongly on pickup and glows dimly when cooling).
  const ringMat = new THREE.MeshBasicMaterial({ color: mainHex });
  const archGlow = new THREE.Mesh(new THREE.TorusGeometry(r + 0.12, 0.24, 8, 36, Math.PI), ringMat);
  archGlow.position.y = legH - 0.3;
  group.add(archGlow);

  // Two inner neon filaments that rotate slowly inside the arch.
  const innerMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.9 });
  const spin1 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.82, 0.08, 6, 36), innerMat);
  spin1.position.y = legH * 0.55 + r * 0.35;
  const spin2 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.66, 0.07, 6, 32), innerMat);
  spin2.position.y = legH * 0.55 + r * 0.35;
  group.add(spin1, spin2);

  // Translucent hex energy curtain across the opening.
  const ct = getHexTexture();
  const curtainMat = new THREE.MeshBasicMaterial({
    map: ct,
    color: mainHex,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const curtainH = Math.max(3, r + legH);
  const curtainGeo = new THREE.PlaneGeometry(r * 2, curtainH);
  curtainGeo.translate(0, curtainH / 2, 0);
  const curtain = new THREE.Mesh(curtainGeo, curtainMat);
  curtain.position.y = 0.1;
  group.add(curtain);

  // Top banner with shield+bolt (green) or attack chevrons (red).
  const signMat = new THREE.MeshBasicMaterial({ map: bannerTexture(gate.spec.category) });
  const signGeo = new THREE.PlaneGeometry(6.2, 1.55);
  const signFront = new THREE.Mesh(signGeo, signMat);
  signFront.position.set(0, legH + r + 2.0, -0.02);
  signFront.rotation.y = Math.PI; // -Z side of group faces oncoming drivers with non-mirrored text
  const signBack = new THREE.Mesh(signGeo, signMat);
  signBack.position.set(0, legH + r + 2.0, 0.02);
  group.add(signFront, signBack);
  // Same double-sided fix for recharge bar background & fill (facing -Z oncoming traffic too):


  // Recharge progress bar above the banner: fills up over 5 s.
  const barBg = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.42), new THREE.MeshBasicMaterial({ color: 0x140826, side: THREE.DoubleSide }));
  barBg.position.set(0, legH + r + 3.15, 0.05);
  const fillGeo = new THREE.PlaneGeometry(5.0, 0.26);
  fillGeo.translate(-2.5, 0, 0);
  const fillMat = new THREE.MeshBasicMaterial({ color: green ? mainHex : accentHex, side: THREE.DoubleSide });
  const barFill = new THREE.Mesh(fillGeo, fillMat);
  barFill.position.set(2.5, legH + r + 3.15, -0.04);
  group.add(barBg, barFill);

  // Big floating countdown number (5..1) drawn on a sprite above the gate.
  const cnv = document.createElement('canvas');
  cnv.width = 128; cnv.height = 128;
  const cctx = cnv.getContext('2d')!;
  const numTex = new THREE.CanvasTexture(cnv);
  numTex.colorSpace = THREE.SRGBColorSpace;
  const numSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: numTex, transparent: true, depthWrite: false }));
  numSprite.scale.set(4.2, 4.2, 1);
  numSprite.position.set(0, legH + r + 5.1, 0);
  numSprite.visible = false;
  group.add(numSprite);
  let lastDrawn = -1;

  const drawNumber = (n: number) => {
    if (n === lastDrawn) return;
    lastDrawn = n;
    cctx.clearRect(0, 0, 128, 128);
    cctx.beginPath();
    cctx.arc(64, 64, 56, 0, Math.PI * 2);
    cctx.fillStyle = 'rgba(18, 8, 40, 0.85)';
    cctx.fill();
    cctx.strokeStyle = green ? '#4dff88' : '#ffd23f';
    cctx.lineWidth = 7;
    cctx.stroke();
    cctx.fillStyle = '#ffffff';
    cctx.font = '900 82px sans-serif';
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    cctx.fillText(String(n), 64, 70);
    numTex.needsUpdate = true;
  };

  return {
    group,
    update(g, time, number, fraction) {
      // Flash on pickup and when it finishes recharging.
      const flash = g.glow + g.readyFlash * 0.8;
      const pulse = green ? 0.5 + Math.sin(time * 3.2) * 0.12 : 0.7 + Math.sin(time * 5) * 0.2;
      if (fraction <= 0) {
        ringMat.color.setHex(mainHex).multiplyScalar(1.2 + flash * 1.5);
        curtainMat.opacity = Math.min(0.9, 0.2 + Math.sin(time * 2.4) * 0.06 + flash * 0.7);
        innerMat.opacity = 0.85;
        spin1.rotation.z = time * 0.8;
        spin2.rotation.z = -time * 1.3;
        barFill.visible = false;
      } else {
        // Recharging: faint outline, energy fills up with fraction (0 -> 1).
        ringMat.color.setHex(0x2a4d3a);
        if (!green) ringMat.color.setHex(0x5a2230);
        curtainMat.opacity = 0.02 + (1 - fraction) * 0.12;
        innerMat.opacity = 0.2 + pulse * 0.2;
        spin1.rotation.z = time * 0.25;
        spin2.rotation.z = -time * 0.35;
        barFill.visible = true;
        barFill.scale.x = Math.max(0.01, 1 - fraction);
      }
      numSprite.visible = number > 0;
      if (number > 0) {
        drawNumber(number);
        const s = 4.0 + Math.sin(time * 9) * 0.25;
        numSprite.scale.set(s, s, 1);
      }
    },
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      numTex.dispose();
      (numSprite.material as THREE.Material).dispose();
    },
  };
}

/** Single Pulse Mine visual instance (from a fixed pool in GameWorld). */
export interface MineVisual {
  group: THREE.Group;
  update(m: MineState | undefined, time: number): void;
  dispose(): void;
}

export function createMineVisual(): MineVisual {
  const group = new THREE.Group();
  group.name = 'pulse-mine';
  const baseGeo = new THREE.CylinderGeometry(1.1, 1.32, 0.28, 8);
  const baseMat = new THREE.MeshLambertMaterial({ color: 0x25113d });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.14;
  group.add(base);

  // Outer rim light ring (rotates).
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xff2a3c });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.1, 8, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.29;
  group.add(rim);

  // Central pulsing core dome.
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xff4054 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), coreMat);
  core.position.y = 0.28;
  group.add(core);

  // Alien spikes around the housing (merged geometry).
  const spikeParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4; color: number }> = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    spikeParts.push({ geo: new THREE.ConeGeometry(0.11, 0.52, 5), matrix: mtx(Math.cos(a) * 0.9, 0.42, Math.sin(a) * 0.9, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5), color: 0xc4b2ff });
  }
  const spikes = new THREE.Mesh(mergeColored(spikeParts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(spikes);

  // Ground warning ring decal (marks the danger footprint).
  const warnMat = new THREE.MeshBasicMaterial({
    map: getMineWarningTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.9,
  });
  const warnGeo = new THREE.PlaneGeometry(6.4, 6.4);
  warnGeo.rotateX(-Math.PI / 2);
  const warn = new THREE.Mesh(warnGeo, warnMat);
  warn.position.y = 0.06;
  group.add(warn);

  // Soft pulsing energy glow (no real-time light needed).
  const glowMat = new THREE.SpriteMaterial({
    map: makeGlowDotTexture(),
    color: 0xff2b4a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.position.y = 1.0;
  glow.scale.set(4.2, 4.2, 1);
  group.add(glow);

  group.visible = false;
  return {
    group,
    update(m, time) {
      if (!m || !m.active) { group.visible = false; return; }
      group.visible = true;
      group.position.set(m.x, m.y + 0.03, m.z);
      group.rotation.y = m.heading;
      const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);
      const arm = m.armFlash;
      core.scale.setScalar(1 + pulse * 0.2 + arm * 0.35);
      coreMat.color.setRGB(1, 0.18 + pulse * 0.3, 0.22 + pulse * 0.2);
      rim.rotation.z = time * 2.4;
      warnMat.opacity = 0.5 + pulse * 0.45;
      warn.scale.setScalar(0.92 + pulse * 0.18 + arm * 0.3);
      glow.scale.setScalar(3.2 + pulse * 1.8);
      glowMat.opacity = 0.5 + pulse * 0.4;
    },
    dispose() {
      group.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.geometry) mesh.geometry.dispose(); });
    },
  };
}

/** Plasma Shield bubble that wraps the player's kart. */
export interface ShieldVisual {
  group: THREE.Group;
  update(active: boolean, remaining: number, x: number, y: number, z: number, time: number): void;
}

export function createShieldVisual(scene: THREE.Scene): ShieldVisual {
  const group = new THREE.Group();
  group.name = 'plasma-shield';
  const geo = new THREE.SphereGeometry(2.85, 26, 18);
  const shellMat = new THREE.MeshBasicMaterial({
    map: getHexTexture(),
    color: 0x3be8ff,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  shellMat.map!.repeat.set(3, 2);
  const bubble = new THREE.Mesh(geo, shellMat);
  bubble.scale.set(1, 0.76, 1.18);
  bubble.position.y = 0.95;
  group.add(bubble);

  // Solid soft inner glow shell so the bubble reads from any angle.
  const fill = new THREE.Mesh(
    new THREE.SphereGeometry(2.82, 22, 16),
    new THREE.MeshBasicMaterial({ color: 0x1fb6ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  fill.scale.copy(bubble.scale);
  fill.position.copy(bubble.position);
  group.add(fill);

  const bandMat = new THREE.MeshBasicMaterial({ color: 0x9cfaff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const band = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.06, 6, 40), bandMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.95;
  group.add(band);

  group.visible = false;
  scene.add(group);
  return {
    group,
    update(active, remaining, x, y, z, time) {
      group.visible = active;
      if (!active) return;
      group.position.set(x, y - 0.3, z);
      const ending = remaining < 1.2;
      const rate = ending ? 20 : 6;
      const pulse = Math.sin(time * rate) * 0.5 + 0.5;
      shellMat.opacity = (ending ? 0.16 : 0.26) + pulse * (ending ? 0.4 : 0.16);
      band.rotation.z = time * 1.4;
      bubble.rotation.y = time * 0.35;
      bubble.rotation.z = time * 0.2;
    },
  };
}

/** Volt Surge electric arcs & ring wrapped around a kart (used by player and cheating rival). */
export interface VoltVisual {
  group: THREE.Group;
  update(active: boolean, x: number, y: number, z: number, time: number): void;
}

export function createVoltVisual(scene: THREE.Scene, colorHex = 0x59f3ff): VoltVisual {
  const group = new THREE.Group();
  group.name = 'volt-surge';
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 6, 30), mat);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.08, 6, 28), mat);
  r2.rotation.x = Math.PI / 2;
  r2.position.y = 0.7;
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(2.55, 18, 12),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  aura.scale.set(1, 0.62, 1.15);
  aura.position.y = 0.8;
  group.add(r1, r2, aura);
  group.visible = false;
  scene.add(group);
  return {
    group,
    update(active, x, y, z, time) {
      group.visible = active;
      if (!active) return;
      group.position.set(x, y - 0.3, z);
      r1.rotation.set(time * 9, time * 4, time * 7);
      r2.rotation.set(Math.PI / 2 + Math.sin(time * 12) * 0.3, time * 11, 0);
      aura.scale.set(1 + Math.sin(time * 40) * 0.06, 0.62, 1.15 + Math.cos(time * 36) * 0.08);
    },
  };
}

/** Pool of expanding shockwave rings for mine explosions, shield hits and gate pickups. */
export class ShockwavePool {
  private readonly items: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; duration: number; maxR: number }> = [];
  private cursor = 0;

  constructor(scene: THREE.Scene, count = 5) {
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: getShockRingTexture(),
        color: 0xff4054,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.items.push({ mesh, mat, t: 99, duration: 0.65, maxR: 13 });
    }
  }

  spawn(x: number, y: number, z: number, color: number, maxRadius = 13, duration = 0.65): void {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.t = 0;
    it.duration = duration;
    it.maxR = maxRadius;
    it.mat.color.setHex(color);
    it.mesh.position.set(x, y + 0.12, z);
    it.mesh.visible = true;
  }

  update(dt: number): void {
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.t += dt;
      const f = it.t / it.duration;
      if (f >= 1) { it.mesh.visible = false; it.mat.opacity = 0; continue; }
      const easeOut = 1 - (1 - f) * (1 - f);
      const r = 1 + (it.maxR - 1) * easeOut;
      it.mesh.scale.set(r, 1, r);
      it.mat.opacity = (1 - f) * 0.95;
    }
  }

  clear(): void {
    for (const it of this.items) { it.mesh.visible = false; it.t = 99; }
  }
}

/** Weapon flavours for Double Strike, matched to character/vehicle identity. */
export type WeaponFlavor = 'bazooka' | 'cannon' | 'gun';

/**
 * Builds the weapon a driver brings out for Double Strike. Origin at the grip,
 * barrel pointing along +Z (the character's forward), ready to mount on the
 * Chest bone so the torso twist carries the aim.
 */
export function buildWeaponProp(flavor: WeaponFlavor, accent = 0xffa02e): THREE.Group {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: 0x23202e });
  const metal = new THREE.MeshLambertMaterial({ color: 0x8f97ad });
  const glow = new THREE.MeshBasicMaterial({ color: accent });
  if (flavor === 'bazooka') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 12), dark);
    tube.rotation.x = Math.PI / 2;
    tube.position.z = 0.45;
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 12), metal);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.z = 1.28;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.22), glow);
    sight.position.set(0, 0.18, 0.55);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.09), dark);
    grip.position.set(0, -0.16, 0.18);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8), glow);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0.16, -0.05, 0.2);
    g.add(tube, muzzle, sight, grip, tank);
  } else if (flavor === 'cannon') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.15, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.4;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.55), dark);
    housing.position.z = -0.15;
    const coreGlow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), glow);
    coreGlow.position.set(0, 0.05, 0.12);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.4), glow);
    finL.position.set(-0.2, 0.12, -0.1);
    const finR = finL.clone();
    finR.position.x = 0.2;
    const twin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 8), dark);
    twin.rotation.x = Math.PI / 2;
    twin.position.set(0.16, -0.14, 0.3);
    const twin2 = twin.clone();
    twin2.position.x = -0.16;
    g.add(barrel, housing, coreGlow, finL, finR, twin, twin2);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.62), metal);
    body.position.z = 0.18;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.62);
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.2), glow);
    cell.position.set(0, 0.05, 0.1);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.08), dark);
    grip.position.set(0, -0.16, -0.02);
    grip.rotation.x = 0.3;
    g.add(body, barrel, cell, grip);
  }
  return g;
}

/**
 * Lock-on marker floated above a Double Strike target: a spinning reticle ring
 * with four corner brackets. Billboarding and placement are owned by GameWorld.
 */
export function buildLockOnMarker(): { group: THREE.Group; setColor(hex: number): void } {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.95, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.055, 8, 40), mat);
  group.add(ring);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.07), mat);
    arm.position.set(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0);
    arm.rotation.z = a + Math.PI / 2;
    group.add(arm);
  }
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat);
  group.add(dot);
  group.visible = false;
  return {
    group,
    setColor(hex: number) { mat.color.setHex(hex); },
  };
}

/** Double Strike rocket projectile prop (nose along +Z, for lookAt steering). */
export function buildRocketProp(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.85, 10), new THREE.MeshLambertMaterial({ color: 0xd8d3c8 }));
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.4, 10), new THREE.MeshBasicMaterial({ color: 0xff5a26 }));
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.62;
  const finMat = new THREE.MeshBasicMaterial({ color: 0xffa02e });
  for (let k = 0; k < 3; k++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.26), finMat);
    const a = (k * Math.PI * 2) / 3;
    fin.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, -0.34);
    fin.rotation.z = a;
    g.add(fin);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9 }));
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -0.62;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowDotTexture(), color: 0xff8a2b, transparent: true, opacity: 0.55, depthWrite: false }));
  halo.scale.set(1.6, 1.6, 1);
  g.add(body, nose, flame, halo);
  g.visible = false;
  return g;
}
