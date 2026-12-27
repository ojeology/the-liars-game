import * as THREE from 'three';

/** ALIEN RACING colour palette. Bright, saturated, and cheap to render. */
export const PALETTE = {
  skyTop: 0x2a0f5c,
  skyMid: 0x7b2cbf,
  skyHorizon: 0xff8fb1,
  fog: 0xf3a0c4,
  grass: 0x3fd08a,
  grassDark: 0x2aa86e,
  asphalt: 0x3b2a63,
  asphaltLight: 0x4d3a7c,
  magenta: 0xff3ea5,
  cyan: 0x2de2e6,
  lime: 0xb6ff3b,
  sun: 0xffd23f,
  white: 0xfff4ff,
  rock: 0x6c4f9a,
  crystal: [0x2de2e6, 0xff3ea5, 0xb6ff3b, 0xffd23f, 0x9d6bff],
} as const;

export function colorOf(hex: number): THREE.Color {
  return new THREE.Color(hex);
}
