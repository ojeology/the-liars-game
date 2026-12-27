import * as THREE from 'three';
import { createKartModel, KartModel } from '../vehicle/kartModel';
import { createKartState } from '../vehicle/kartPhysics';
import { Character, createCharacter, poseStanding } from '../characters/character';
import { City, createCity } from '../environment/cityscape';
import { instanced } from '../assets/models';
import { makeCanvasTexture } from '../render/textures';
import { CinematicAudio } from './cinematicAudio';

/**
 * ALIEN RACING opening cinematic, rendered in real time with three.js.
 *
 * Scenes (about 36 seconds in total):
 *   0  Earth at peace: a city skyline at dusk-blue daylight, a slow camera push.
 *   1  The invasion: the sky darkens, a mothership and a fleet descend.
 *   2  Emperor Zarnok: the alien leader in a violet hall, issuing the challenge.
 *   3  Marcus Vale: the human hero beside his kart, camera moving from face to machine.
 *   4  Title card: the ALIEN RACING logo (drawn by the React overlay).
 *
 * Every scene is original. Sound is synthesised by CinematicAudio.
 */

export interface CinematicCallbacks {
  /** Caption text (null clears it). sub is an optional second line. */
  onCaption(text: string | null, sub: string | null): void;
  /** Called when a new scene begins. */
  onScene(index: number): void;
  /** Called at scene cuts and dramatic moments (the overlay flashes white). */
  onFlash(): void;
  /** Called when the sequence ends (or is skipped). */
  onEnd(): void;
}

interface Shot {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

interface CaptionCue {
  at: number;
  text: string;
  sub?: string;
}

interface SceneDef {
  duration: number;
  captions: CaptionCue[];
  shot(p: number): Shot;
  /** Per-frame animation with local progress 0..1. */
  animate(p: number, time: number, dt: number): void;
  show(): void;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const lerpShot = (a: Shot, b: Shot, t: number): Shot => {
  const e = ease(Math.min(1, Math.max(0, t)));
  return {
    pos: [lerp(a.pos[0], b.pos[0], e), lerp(a.pos[1], b.pos[1], e), lerp(a.pos[2], b.pos[2], e)],
    look: [lerp(a.look[0], b.look[0], e), lerp(a.look[1], b.look[1], e), lerp(a.look[2], b.look[2], e)],
    fov: lerp(a.fov, b.fov, e),
  };
};

function gradientDome(top: number, horizon: number, radius = 700): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 24, 14);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const topC = new THREE.Color(top);
  const horC = new THREE.Color(horizon);
  for (let i = 0; i < pos.count; i++) {
    const h = THREE.MathUtils.clamp(pos.getY(i) / radius, 0, 1);
    c.copy(horC).lerp(topC, Math.pow(h, 0.7));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, transparent: true }));
}

export class IntroCinematic {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
  private readonly audio = new CinematicAudio();
  private readonly callbacks: CinematicCallbacks;
  private readonly defs: SceneDef[] = [];
  private readonly starts: number[] = [];
  private readonly totalDuration: number;
  private elapsed = 0;
  private time = 0;
  private lastNow = 0;
  private rafId = 0;
  private sceneIndex = -1;
  private captionKey = '';
  private finished = false;
  private disposed = false;
  private readonly onResize = () => this.resize();

  // Shared world objects
  private readonly cityGroup = new THREE.Group();
  private readonly day: THREE.Mesh;
  private readonly dusk: THREE.Mesh;
  private readonly fleet = new THREE.Group();
  private readonly saucers: THREE.Group[] = [];
  private readonly throne = new THREE.Group();
  private readonly hero = new THREE.Group();
  private heroKart: KartModel | null = null;
  private readonly heroState = createKartState();
  private screenMat: THREE.MeshBasicMaterial | null = null;
  private city: City | null = null;
  private zarnok: Character | null = null;
  private marcus: Character | null = null;
  private beam: THREE.Mesh | null = null;
  private glance = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: CinematicCallbacks) {
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x05020c);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Daytime dome and dusk overlay for the invasion
    this.day = gradientDome(0x3f9be8, 0xd9ecf7);
    this.dusk = gradientDome(0x12041f, 0xff4d6d);
    (this.dusk.material as THREE.MeshBasicMaterial).opacity = 0;
    this.scene.add(this.day, this.dusk);

    this.buildCity();
    this.buildFleet();
    this.buildThrone();
    this.buildHangar();
    this.scene.add(this.cityGroup, this.fleet, this.throne, this.hero);

    this.defs = [this.sceneEarth(), this.sceneInvasion(), this.sceneZarnok(), this.sceneHero(), this.sceneTitle()];
    let t = 0;
    for (const d of this.defs) {
      this.starts.push(t);
      t += d.duration;
    }
    this.totalDuration = t;

    this.resize();
    window.addEventListener('resize', this.onResize);
    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** Starts the score (must be called from a user gesture). */
  begin(): void {
    this.audio.start();
  }

  /** Jumps to the title card, then ends the sequence. */
  skip(): void {
    if (this.finished) return;
    this.elapsed = this.starts[this.starts.length - 1];
    this.finish();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.audio.dispose();
    this.heroKart?.dispose();
    this.city?.dispose();
    this.zarnok?.dispose();
    this.marcus?.dispose();
    this.renderer.dispose();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.callbacks.onEnd();
  }

  // ---------------------------------------------------------------- world building

  private buildCity(): void {
    this.city = createCity();
    this.cityGroup.add(this.city.group);
    const sun = new THREE.DirectionalLight(0xfff0d2, 2.3);
    sun.position.set(-50, 90, 60);
    // Lights live inside the city group so they only affect the city scenes.
    this.cityGroup.add(sun, new THREE.HemisphereLight(0xcfe6ff, 0x8a8378, 1.5));
  }

  private buildFleet(): void {
    // Mothership: a lathe-turned hull with stepped decks, light rings and a docking beam.
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3a3358, roughness: 0.55, metalness: 0.45, flatShading: true });
    const profile = [[0, -9], [9, -9], [12, -7], [30, -5], [44, -1.2], [46, 0.4], [42, 2], [27, 4], [22, 7.5], [14, 9], [9, 13], [0, 14]].map(([a, b]) => new THREE.Vector2(a, b));
    this.fleet.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 48), hullMat));
    const rings: Array<[number, number, number]> = [[45.6, 0.2, 0xff3ea5], [28, -5.3, 0x2de2e6], [22.4, 7.4, 0x2de2e6], [10.5, -8.6, 0xb6ff3b]];
    for (const [r, y, c] of rings) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.42, 6, 72), new THREE.MeshBasicMaterial({ color: c, fog: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.fleet.add(ring);
    }
    // Hull plating and lit ports
    const o = new THREE.Object3D();
    const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 0.8, 9), hullMat, 36);
    const ports = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false }), 72);
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; o.position.set(Math.sin(a) * 35, -3.6, Math.cos(a) * 35); o.rotation.set(-0.27, a, 0, 'YXZ'); o.updateMatrix(); plates.setMatrixAt(i, o.matrix); }
    for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; o.position.set(Math.sin(a) * 45.2, -0.75, Math.cos(a) * 45.2); o.rotation.set(0, a, 0); o.updateMatrix(); ports.setMatrixAt(i, o.matrix); }
    this.fleet.add(plates, ports);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(8, 22, 110, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x9dffb0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.beam.position.y = -64;
    this.fleet.add(this.beam);

    // Escort saucers
    const discGeo = new THREE.LatheGeometry([[0, -1.1], [2.4, -1], [5.6, 0], [5.2, 0.5], [2.6, 1], [2, 1.9], [0, 2.4]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
    const glowGeo = new THREE.TorusGeometry(5.3, 0.22, 6, 32);
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xb6ff3b : 0xff3ea5, fog: false }));
      ring.rotation.x = Math.PI / 2;
      g.add(new THREE.Mesh(discGeo, hullMat), ring);
      this.saucers.push(g);
      this.fleet.add(g);
    }
    this.fleet.visible = false;
  }

  private buildThrone(): void {
    this.throne.add(gradientDome(0x0d0220, 0x5b1f8f, 400));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x1d0f35, roughness: 0.35, metalness: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.throne.add(floor);
    // Dais with lit steps
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.CylinderGeometry(3.6 - i * 0.7, 3.8 - i * 0.7, 0.18, 48), new THREE.MeshStandardMaterial({ color: 0x3b2168, roughness: 0.5, metalness: 0.3 }));
      step.position.y = 0.09 + i * 0.18;
      step.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(3.62 - i * 0.7, 0.025, 6, 64), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff3ea5 : 0x2de2e6 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = step.position.y + 0.09;
      this.throne.add(step, rim);
    }
    // Ribbed columns curving away on both sides
    const colGeo = new THREE.CylinderGeometry(0.55, 0.85, 13, 10);
    const colMat = new THREE.MeshStandardMaterial({ color: 0x4a2b7d, roughness: 0.6, flatShading: true });
    const stripGeo = new THREE.BoxGeometry(0.12, 10, 0.12);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const x = s * (5.5 + i * 0.5), z = -3 - i * 4.4;
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(x, 6.5, z);
      const strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0xb6ff3b : 0x2de2e6 }));
      strip.position.set(x - s * 0.62, 5.6, z + 0.35);
      this.throne.add(col, strip);
    }
    // Hologram of Earth, his prize
    const earthTex = makeCanvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#1f6fc4'; c.fillRect(0, 0, w, h);
      const blob = (x: number, y: number, r: number, f: string) => { c.fillStyle = f; c.beginPath(); for (let a = 0; a < 6.3; a += 0.25) { const k = r * (0.7 + 0.35 * Math.sin(a * 3 + x) + 0.18 * Math.sin(a * 7 + y)); c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * 0.8); } c.fill(); };
      blob(120, 95, 48, '#4fae57'); blob(150, 170, 34, '#5dba5a'); blob(275, 90, 40, '#c9b26a'); blob(285, 150, 42, '#4fae57'); blob(370, 80, 62, '#6cbb5e'); blob(430, 180, 28, '#c9a55f');
      c.fillStyle = '#f4fbff'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 18, w, 18);
      c.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 26; i++) { c.beginPath(); c.ellipse((i * 97) % w, 30 + ((i * 53) % 200), 26 + (i % 4) * 9, 5 + (i % 3) * 2, 0, 0, 6.3); c.fill(); }
    });
    this.screenMat = new THREE.MeshBasicMaterial({ map: earthTex, transparent: true, opacity: 0.9 });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 20), this.screenMat);
    globe.name = 'globe';
    globe.position.set(3.1, 3.3, -3.2);
    this.throne.add(globe);
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.02, 6, 64), new THREE.MeshBasicMaterial({ color: 0x2de2e6 }));
    orbit.position.copy(globe.position);
    orbit.rotation.x = 1.2;
    this.throne.add(orbit);

    this.zarnok = createCharacter('zarnok');
    this.zarnok.mesh.castShadow = true;
    this.zarnok.root.position.y = 0.54;
    this.zarnok.root.scale.setScalar(1.12);
    // Royal cape hanging from the shoulders
    const capeGeo = new THREE.CylinderGeometry(0.27, 0.62, 1.32, 20, 6, true, Math.PI * 0.56, Math.PI * 0.88);
    const cape = new THREE.Mesh(capeGeo, new THREE.MeshStandardMaterial({ color: 0xb3134f, roughness: 0.8, side: THREE.DoubleSide }));
    cape.castShadow = true;
    const chest = this.zarnok.bone('Chest');
    const pos = new THREE.Vector3();
    for (let b: THREE.Object3D | null = chest; b && b !== this.zarnok.root; b = b.parent) pos.add(b.position);
    cape.position.set(-pos.x, 0.86 - pos.y, 0.05 - pos.z);
    cape.name = 'cape';
    chest.add(cape);
    this.throne.add(this.zarnok.root);

    const key = new THREE.SpotLight(0xffe3c8, 120, 30, 0.5, 0.6);
    key.position.set(-3.5, 7, 6);
    key.target.position.set(0, 1.4, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0006;
    const rimA = new THREE.PointLight(0x2de2e6, 26, 14);
    rimA.position.set(2.6, 3, -2.2);
    const rimB = new THREE.PointLight(0xff3ea5, 26, 14);
    rimB.position.set(-2.8, 2.4, -2);
    this.throne.add(key, key.target, rimA, rimB, new THREE.HemisphereLight(0xb79aff, 0x2a0f4d, 0.9));
    this.throne.visible = false;
  }

  private buildHangar(): void {
    // Marcus' workshop: painted floor, brick and shutter back wall, tyres, crates and work lights.
    const wallTex = makeCanvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#2b3350'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) for (let x = -1; x < 17; x++) { const v = (x * 7 + y * 13) % 5; c.fillStyle = ['#39446b', '#3f4b74', '#354065', '#434f7a', '#3b4670'][(v + 5) % 5]; c.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); }
      c.fillStyle = '#8b93a8'; c.fillRect(170, 40, 172, h);
      for (let y = 40; y < h; y += 12) { c.fillStyle = y % 24 ? '#a4acc0' : '#959db2'; c.fillRect(172, y, 168, 10); }
      c.fillStyle = '#ff7a1f'; c.fillRect(170, 92, 172, 10); c.fillStyle = '#ffffff'; c.fillRect(170, 104, 172, 5);
      c.fillStyle = '#ffffff'; c.font = 'italic 900 46px sans-serif'; c.textAlign = 'center'; c.fillText('VALE', 256, 82);
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(22, 8), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }));
    wall.position.set(0, 4, -4.6);
    wall.receiveShadow = true;
    const floorTex = makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#59607a'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)'; c.fillRect((i * 97) % w, (i * 57) % h, 3, 2); }
      c.strokeStyle = 'rgba(20,24,40,0.5)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h);
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(9, 9);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.hero.add(gradientDome(0x0a1230, 0x1d2950, 300), wall, floor);
    // Tyre stacks, crates and strip lights
    const tyreGeo = new THREE.TorusGeometry(0.36, 0.17, 10, 22);
    tyreGeo.rotateX(Math.PI / 2);
    const tyres = new THREE.InstancedMesh(tyreGeo, new THREE.MeshStandardMaterial({ color: 0x20222b, roughness: 0.95 }), 9);
    const o = new THREE.Object3D();
    for (let i = 0; i < 9; i++) { o.position.set([3.9, 4.9, -4.6][Math.floor(i / 4)] ?? 3.9, 0.17 + (i % 4) * 0.33, [-3.6, -3.1, -3.5][Math.floor(i / 4)] ?? -3.6); o.updateMatrix(); tyres.setMatrixAt(i, o.matrix); }
    tyres.castShadow = true;
    const boxes = instanced('crate', [{ x: -3.4, y: 0, z: -3.7, rot: 0.2, scale: 1.1 }, { x: -3.4, y: 0.94, z: -3.7, rot: -0.3, scale: 0.9 }, { x: 2.8, y: 0, z: -3.9, rot: 0.5, scale: 1.0 }], { '#3c3c3c': 0x2f3348, '#a86c24': 0xff8a2a, '#787878': 0x8d93ad });
    boxes.castShadow = true;
    this.hero.add(tyres, boxes);
    for (const x of [-3, 3]) { const tube = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.16), new THREE.MeshBasicMaterial({ color: 0xe8f7ff })); tube.position.set(x, 5.2, -2); this.hero.add(tube); }

    this.heroKart = createKartModel({ driver: 'none', theme: 'hero', plateNumber: '1' });
    this.heroKart.root.position.set(-1.35, 0, -0.9);
    this.heroKart.root.rotation.y = 0.5;
    this.heroKart.root.traverse((m) => { if ((m as THREE.Mesh).isMesh && !((m as THREE.Mesh).material as THREE.Material).transparent) { m.castShadow = true; } });
    this.marcus = createCharacter('hero');
    this.marcus.mesh.castShadow = true;
    this.marcus.root.position.set(0.95, 0, 0.35);
    this.marcus.root.scale.setScalar(1.12);
    this.hero.add(this.heroKart.root, this.marcus.root);

    const key = new THREE.SpotLight(0xffe2c0, 190, 30, 0.62, 0.5);
    key.position.set(4.5, 6.5, 6);
    key.target.position.set(0, 1, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0006;
    const rim = new THREE.DirectionalLight(0x5fd8ff, 1.5);
    rim.position.set(-4, 5, -6);
    this.hero.add(key, key.target, rim, new THREE.HemisphereLight(0xbcd0ff, 0x39405c, 1.15));
    this.hero.visible = false;
  }

  // ---------------------------------------------------------------- scenes

  private setVisible(group: 'city' | 'fleet' | 'throne' | 'hero'): void {
    this.cityGroup.visible = group === 'city' || group === 'fleet';
    this.fleet.visible = group === 'fleet';
    this.throne.visible = group === 'throne';
    this.hero.visible = group === 'hero';
    this.day.visible = this.dusk.visible = this.cityGroup.visible;
    this.scene.fog = this.cityGroup.visible ? new THREE.Fog(0xd3e6f2, 90, 420) : null;
  }

  private sceneEarth(): SceneDef {
    return {
      duration: 8,
      captions: [
        { at: 0.3, text: 'EARTH.', sub: 'A world at peace.' },
        { at: 4.2, text: 'An ordinary morning.', sub: 'Nobody looked up.' },
      ],
      shot: (p) =>
        p < 0.5
          ? lerpShot({ pos: [-5, 40, 44], look: [0, 16, -70], fov: 50 }, { pos: [-2, 21, 26], look: [0, 9, -60], fov: 50 }, p / 0.5)
          : lerpShot({ pos: [5.6, 1.75, 6], look: [8.6, 1.9, -22], fov: 46 }, { pos: [4.6, 1.95, -1], look: [7.4, 3.2, -34], fov: 50 }, (p - 0.5) / 0.5),
      animate: (_p, time, dt) => {
        (this.dusk.material as THREE.MeshBasicMaterial).opacity = 0;
        this.city?.update(dt, time, 0);
      },
      show: () => this.setVisible('city'),
    };
  }

  private sceneInvasion(): SceneDef {
    return {
      duration: 9,
      captions: [
        { at: 0.2, text: 'THEN, THE SKY OPENED.' },
        { at: 3.4, text: 'A fleet of starships blotted out the sun.' },
        { at: 6.6, text: 'Earth had no answer.' },
      ],
      shot: (p) => {
        if (p < 0.34) return lerpShot({ pos: [4, 2.2, 14], look: [2, 14, -60], fov: 58 }, { pos: [3, 2.4, 11], look: [0, 40, -90], fov: 62 }, p / 0.34);
        if (p < 0.66) return lerpShot({ pos: [-9, 46, 40], look: [0, 74, -110], fov: 60 }, { pos: [9, 40, 30], look: [0, 72, -110], fov: 56 }, (p - 0.34) / 0.32);
        return lerpShot({ pos: [3.4, 1.5, 9], look: [7.6, 1.9, -18], fov: 52 }, { pos: [2.8, 1.3, 13], look: [7.2, 3.2, -18], fov: 54 }, (p - 0.66) / 0.34);
      },
      animate: (p, time, dt) => {
        const dark = ease(Math.min(1, p * 2.4));
        (this.dusk.material as THREE.MeshBasicMaterial).opacity = dark * 0.92;
        const fog = this.scene.fog as THREE.Fog | null;
        fog?.color.set(0xd3e6f2).lerp(new THREE.Color(0xb0506a), dark);
        this.fleet.position.set(0, lerp(170, 88, ease(Math.min(1, p * 1.6))), -125);
        this.fleet.rotation.y = time * 0.05;
        if (this.beam) (this.beam.material as THREE.MeshBasicMaterial).opacity = (0.1 + Math.sin(time * 6) * 0.03) * ease(Math.max(0, Math.min(1, (p - 0.4) * 4)));
        this.saucers.forEach((s, i) => {
          const a = time * 0.32 + (i / this.saucers.length) * Math.PI * 2, r = 62 + (i % 3) * 14;
          s.position.set(Math.cos(a) * r, -14 + (i % 4) * 6 + Math.sin(time + i) * 2, Math.sin(a) * r);
          s.rotation.set(Math.sin(a) * 0.18, -a, Math.cos(a) * 0.18);
        });
        // People freeze and stare first, then run.
        this.city?.update(dt, time, p < 0.6 ? 0.3 : 1);
      },
      show: () => this.setVisible('fleet'),
    };
  }

  private sceneZarnok(): SceneDef {
    return {
      duration: 10,
      captions: [
        { at: 0.2, text: 'ZARNOK, EMPEROR OF THE VOID' },
        { at: 2.2, text: '"Earth is mine. Kneel, and your world survives."' },
        { at: 5.4, text: '"Or race me for it. One track. One chance."' },
        { at: 8.4, text: 'The Intergalactic Race begins.' },
      ],
      shot: (p) => {
        if (p < 0.22) return lerpShot({ pos: [0, 1.3, 9.5], look: [0, 2.2, 0], fov: 44 }, { pos: [0.6, 1.5, 6.8], look: [0.2, 1.9, 0], fov: 42 }, p / 0.22);
        if (p < 0.54) return lerpShot({ pos: [0.55, 2.42, 1.75], look: [0.06, 2.36, 0], fov: 34 }, { pos: [0.3, 2.45, 1.45], look: [0.03, 2.38, 0], fov: 33 }, (p - 0.22) / 0.32);
        return lerpShot({ pos: [-2.6, 1.5, 3.6], look: [0.5, 2.1, -0.6], fov: 44 }, { pos: [-1.6, 1.4, 4.6], look: [0.7, 2.1, -0.6], fov: 46 }, (p - 0.54) / 0.46);
      },
      animate: (p, time) => {
        const z = this.zarnok;
        if (!z) return;
        const sec = p * 10;
        const speaking = (sec > 2.2 && sec < 4.9) || (sec > 5.4 && sec < 8.1);
        const syllable = speaking ? Math.abs(Math.sin(time * 9.5) * Math.sin(time * 4.1 + 1)) : 0;
        poseStanding(z, { time, talk: speaking ? 1 : 0, gesture: ease(Math.min(1, Math.max(0, (sec - 5.2) * 1.6))), lookYaw: Math.sin(time * 0.6) * 0.12, fist: sec > 7.4 ? 1 : 0 });
        z.face({ blink: time % 3.4 < 0.12 ? 1 : 0, lookX: Math.sin(time * 0.6) * 0.3, lookY: -0.1, mouth: syllable * 0.85, smile: sec > 8.1 ? 1 : -0.4, brow: -0.9 });
        const cape = z.bone('Chest').getObjectByName('cape');
        if (cape) cape.rotation.x = -0.06 + Math.sin(time * 1.3) * 0.035;
        const globe = this.throne.getObjectByName('globe');
        if (globe) globe.rotation.y = time * 0.35;
        if (this.screenMat) this.screenMat.opacity = 0.85 + Math.sin(time * 13) * 0.05;
      },
      show: () => this.setVisible('throne'),
    };
  }

  private sceneHero(): SceneDef {
    return {
      duration: 9,
      captions: [
        { at: 0.3, text: 'MARCUS VALE.', sub: "Earth's last hope." },
        { at: 3.8, text: 'He never wanted to be a hero.', sub: 'He just never backed down.' },
        { at: 6.8, text: 'Tonight, he takes the wheel.' },
      ],
      shot: (p) => {
        if (p < 0.4) return lerpShot({ pos: [1.5, 1.82, 2.1], look: [0.98, 1.86, 0.35], fov: 32 }, { pos: [1.2, 1.88, 1.75], look: [0.95, 1.9, 0.35], fov: 30 }, p / 0.4);
        if (p < 0.62) return lerpShot({ pos: [-3.4, 0.55, 2.2], look: [-1.2, 0.6, -0.6], fov: 40 }, { pos: [-2.2, 0.7, 2.9], look: [-1.0, 0.7, -0.6], fov: 40 }, (p - 0.4) / 0.22);
        return lerpShot({ pos: [2.3, 1.1, 4.0], look: [0.0, 1.15, -0.3], fov: 42 }, { pos: [0.4, 1.3, 4.9], look: [-0.25, 1.15, -0.3], fov: 40 }, (p - 0.62) / 0.38);
      },
      animate: (p, time, dt) => {
        const m = this.marcus;
        if (m) {
          const sec = p * 9, ready = ease(Math.min(1, Math.max(0, (sec - 6.6) * 1.5)));
          // He looks over at the kart, then back at us, determined.
          const glance = sec > 2.2 && sec < 4.6 ? 1 : 0;
          this.glance += (glance - this.glance) * Math.min(1, dt * 4);
          poseStanding(m, { time, lookYaw: -this.glance * 0.85, lookPitch: this.glance * 0.14, gesture: ready * 0.55, fist: ready });
          m.face({ blink: time % 2.9 < 0.13 ? 1 : 0, lookX: -this.glance * 0.7, lookY: -this.glance * 0.3, mouth: 0, smile: 0.35 + ready * 0.65, brow: -0.25 - ready * 0.45 });
        }
        this.heroKart?.update({ ...this.heroState, steer: Math.sin(time * 0.6) * 0.12 }, dt, time, 'none');
      },
      show: () => this.setVisible('hero'),
    };
  }

  private sceneTitle(): SceneDef {
    const heroScene = this.sceneHero();
    return {
      duration: 4,
      captions: [],
      shot: (p) => lerpShot({ pos: [0.4, 1.3, 4.9], look: [-0.25, 1.15, -0.3], fov: 40 }, { pos: [0.2, 1.4, 5.8], look: [-0.25, 1.2, -0.3], fov: 40 }, p),
      animate: (_p, time, dt) => heroScene.animate(0.98, time, dt),
      show: () => this.setVisible('hero'),
    };
  }

  // ---------------------------------------------------------------- loop

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.time += dt;
    if (!this.finished) this.elapsed += dt;
    if (this.elapsed >= this.totalDuration) this.finish();
    this.step(dt);
    this.rafId = requestAnimationFrame(this.frame);
  };

  private step(dt: number): void {
    let idx = this.defs.length - 1;
    for (let i = 0; i < this.defs.length; i++) {
      if (this.elapsed < this.starts[i] + this.defs[i].duration) {
        idx = i;
        break;
      }
    }
    if (idx !== this.sceneIndex) {
      this.sceneIndex = idx;
      this.defs[idx].show();
      this.callbacks.onScene(idx);
      this.audio.setScene(idx);
      this.audio.playWhoosh();
      this.callbacks.onFlash();
      this.captionKey = '';
    }

    const def = this.defs[idx];
    const local = Math.min(1, Math.max(0, (this.elapsed - this.starts[idx]) / def.duration));
    def.animate(local, this.time, dt);

    // Captions: show the latest cue whose time has passed
    const localSec = this.elapsed - this.starts[idx];
    let cue: CaptionCue | null = null;
    for (const c of def.captions) if (localSec >= c.at) cue = c;
    const key = cue ? `${idx}:${cue.at}` : '';
    if (key !== this.captionKey) {
      this.captionKey = key;
      this.callbacks.onCaption(cue ? cue.text : null, cue?.sub ?? null);
    }

    const shot = def.shot(local);
    this.camera.position.set(shot.pos[0], shot.pos[1], shot.pos[2]);
    this.camera.lookAt(shot.look[0], shot.look[1], shot.look[2]);
    if (Math.abs(this.camera.fov - shot.fov) > 0.01) {
      this.camera.fov = shot.fov;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }
}
