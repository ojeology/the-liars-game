import * as THREE from 'three';
import { TrackData } from './trackData';
import { OBSTACLE_SPECS, type ObstacleSpec } from './obstacleSpecs';
import { instanced, ModelName, Palette, Placement } from '../assets/models';
import { makeCanvasTexture } from '../render/textures';

/** Weathered stone in the planet's own colours. The pack's single rock colour is replaced. */
export const ROCK_PALETTE: Palette = { '#844824': 0xa98a9e };
const CRATE_PALETTE: Palette = { '#3c3c3c': 0x2f3348, '#a86c24': 0xff9a2e, '#787878': 0x8d93ad };

export interface ObstacleInstance { x: number; z: number; radius: number }
export interface ObstacleSet { group: THREE.Group; instances: ObstacleInstance[] }

/**
 * Darkens the foot of a stone and lays moss on upward faces, so rocks look grounded
 * and weathered instead of like one flat colour.
 */
export function stoneMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRock;\nfloat rh(vec3 p){return fract(sin(dot(floor(p),vec3(12.99,78.23,37.72)))*43758.5);}\nfloat rn(vec3 p){vec3 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(rh(p),rh(p+vec3(1,0,0)),f.x),mix(rh(p+vec3(0,1,0)),rh(p+vec3(1,1,0)),f.x),f.y),mix(mix(rh(p+vec3(0,0,1)),rh(p+vec3(1,0,1)),f.x),mix(rh(p+vec3(0,1,1)),rh(p+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fn = normalize(cross(dFdx(vRock), dFdy(vRock)));
        float grain = rn(vRock * 9.0) * 0.6 + rn(vRock * 23.0) * 0.4;
        float strata = smoothstep(0.35, 0.65, rn(vec3(vRock.x * 0.6, vRock.y * 5.0, vRock.z * 0.6)));
        diffuseColor.rgb *= 0.72 + grain * 0.36 + strata * 0.12;
        float moss = smoothstep(0.45, 0.8, abs(fn.y)) * smoothstep(0.9, 1.7, vRock.y + grain) * smoothstep(0.3, 0.6, rn(vRock * 2.2));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.42, 0.22) * (0.75 + grain * 0.5), moss * 0.85);
        diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.1, 0.9, vRock.y));`);
  };
  return m;
}

/** Builds rock clusters and stacked supply crates, each on a painted hazard marking. */
export function buildObstacles(track: TrackData, specs: readonly ObstacleSpec[] = OBSTACLE_SPECS): ObstacleSet {
  const group = new THREE.Group();
  group.name = 'obstacles';
  const instances: ObstacleInstance[] = [];
  const rocks: Record<string, Placement[]> = { rock1: [], rock2: [], rock3: [] };
  const crates: Placement[] = [];
  const marks: THREE.Matrix4[] = [];

  specs.forEach((spec, n) => {
    const i = spec.sample % track.count;
    const x = track.points[i].x + track.rightX[i] * spec.lateral;
    const z = track.points[i].z + track.rightZ[i] * spec.lateral;
    const y = track.points[i].y;
    const h = track.headings[i];
    instances.push({ x, z, radius: spec.radius });
    const at = (dx: number, dz: number) => ({ x: x + Math.cos(h) * dx + Math.sin(h) * dz, z: z - Math.sin(h) * dx + Math.cos(h) * dz });
    marks.push(new THREE.Matrix4().makeRotationY(h).scale(new THREE.Vector3(spec.radius * 2.9, 1, spec.radius * 2.9)).setPosition(x, y + 0.05, z));
    if (spec.kind === 'rocks') {
      rocks[n % 2 ? 'rock1' : 'rock3'].push({ ...at(0.1, 0), y: y - 0.25, rot: n * 1.9, scale: 0.74 });
      rocks.rock2.push({ ...at(-1.05, -0.35), y: y - 0.18, rot: n * 2.7 + 1, scale: 0.44 }, { ...at(0.95, -0.75), y: y - 0.12, rot: n + 2, scale: 0.3 });
      rocks.rock1.push({ ...at(0.75, 0.85), y: y - 0.1, rot: n * 0.7, scale: 0.24 });
    } else {
      crates.push({ ...at(-0.72, 0), y, rot: h + 0.12, scale: 1.5 }, { ...at(0.72, 0.1), y, rot: h - 0.2, scale: 1.5 }, { ...at(0.02, 0.02), y: y + 1.29, rot: h + 0.5, scale: 1.35 });
    }
  });

  const stone = stoneMaterial();
  for (const [name, places] of Object.entries(rocks)) group.add(instanced(name as ModelName, places, ROCK_PALETTE, stone));
  group.add(instanced('crate', crates, CRATE_PALETTE));

  // Painted warning ring: visible from far away, so hazards never surprise the player.
  const tex = makeCanvasTexture(128, 128, (c, w) => {
    c.translate(w / 2, w / 2);
    for (let k = 0; k < 16; k++) {
      c.beginPath();
      c.fillStyle = k % 2 ? '#ffd23f' : '#1b1430';
      c.arc(0, 0, 62, (k / 16) * Math.PI * 2, ((k + 1) / 16) * Math.PI * 2);
      c.arc(0, 0, 49, ((k + 1) / 16) * Math.PI * 2, (k / 16) * Math.PI * 2, true);
      c.fill();
    }
  });
  const markGeo = new THREE.PlaneGeometry(1, 1);
  markGeo.rotateX(-Math.PI / 2);
  const markMesh = new THREE.InstancedMesh(markGeo, new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), marks.length);
  marks.forEach((m, k) => markMesh.setMatrixAt(k, m));
  markMesh.name = 'hazard-marks';
  group.add(markMesh);
  return { group, instances };
}
