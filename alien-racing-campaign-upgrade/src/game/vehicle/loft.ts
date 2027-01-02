import * as THREE from 'three';

/**
 * Lofted hull geometry for the alien vehicles.
 *
 * The champion cars used to be scaled boxes, which is why they read as blocks next to the
 * hero kart. A hull lofted through cross-sections costs the same few hundred triangles but
 * gives a real car silhouette: narrow nose, full hips, cut-off tail, with the shoulder line
 * following the section power.
 *
 * Geometry is built in the game's vehicle space: +Z forward, +Y up, origin on the ground
 * between the rear wheels. The cross-section is a superellipse — `power` 2 is an ellipse,
 * higher values square the shoulders off (armour, haulers) and lower values pinch the nose.
 */

export interface HullStation {
  /** Position along the car (forward is positive). */
  z: number;
  /** Half width at this station. */
  w: number;
  /** Half height at this station. */
  h: number;
  /** Centre height of the section. */
  y: number;
  /** Section squareness override for this station. */
  power?: number;
}

/** One superellipse ring, returned as flat x/z pairs (y is supplied per station). */
function ring(halfW: number, halfH: number, radial: number, power: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < radial; i++) {
    const t = (i / radial) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / power) * halfW;
    const y = Math.sign(s) * Math.pow(Math.abs(s), 2 / power) * halfH;
    pts.push([x, y]);
  }
  return pts;
}

/**
 * Builds a closed lofted hull. `radial` is the section resolution: 12–16 is plenty at the
 * distances these cars are seen from, and it keeps a whole hull under ~300 triangles.
 */
export function loftHull(stations: HullStation[], radial = 14, defaultPower = 3.2): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const n = stations.length;
  const rings: number[][] = [];

  for (let s = 0; s < n; s++) {
    const st = stations[s];
    const pts = ring(st.w, st.h, radial, st.power ?? defaultPower);
    const base = positions.length / 3;
    const idx: number[] = [];
    for (let i = 0; i < radial; i++) {
      positions.push(pts[i][0], st.y + pts[i][1], st.z);
      idx.push(base + i);
    }
    rings.push(idx);
  }

  // Side quads between consecutive sections.
  for (let s = 0; s < n - 1; s++) {
    const a = rings[s];
    const b = rings[s + 1];
    for (let i = 0; i < radial; i++) {
      const j = (i + 1) % radial;
      indices.push(a[i], a[j], b[j], a[i], b[j], b[i]);
    }
  }

  // Flat caps: a fan around the section centroid, so the ends close without extra geometry.
  const cap = (sIdx: number, flip: boolean) => {
    const st = stations[sIdx];
    const centre = positions.length / 3;
    positions.push(0, st.y, st.z);
    const r = rings[sIdx];
    for (let i = 0; i < radial; i++) {
      const j = (i + 1) % radial;
      if (flip) indices.push(centre, r[j], r[i]);
      else indices.push(centre, r[i], r[j]);
    }
  };
  cap(0, true);
  cap(n - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Convenience: a hull mirrored around the car's centreline, for pods and outriggers. */
export function loftPod(stations: HullStation[], radial = 10, power = 2.6): THREE.BufferGeometry {
  return loftHull(stations, radial, power);
}
