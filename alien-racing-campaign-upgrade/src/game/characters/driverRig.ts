import * as THREE from 'three';
import { Character, CharacterBuild, createCharacter, curl, reach, setWorldQuaternion } from './character';

/**
 * Seats a skinned character in a kart and animates it.
 * Hands are held on the steering wheel and feet on the pedals by two-bone IK, so the
 * grip follows the wheel. Pose inputs are smoothed, so motion blends and never snaps.
 */
export type DriverStyle = 'human' | 'alien';

/** Pose inputs produced by the game each frame. */
export interface DriverPose {
  /** Steering input -1..1 (smoothed by the physics). */
  steer: number;
  drifting: boolean;
  /** 0..1 brake held. */
  braking: number;
  /** 0..1 nitro boost active. */
  boosting: number;
  /** 0..1 current speed relative to top speed. */
  speedNorm: number;
  victory: number;
  defeat: number;
  /** 0..1 HEAD BOOST activation: head back, right fist thrown forward. */
  headBoost: number;
}

/** Where the driver attaches to the kart. All positions are in the kart body frame. */
export interface DriverAnchors {
  frame: THREE.Object3D;
  kartRoot: THREE.Object3D;
  wheel: THREE.Object3D;
  /** Hip position. */
  seat: THREE.Vector3;
  pedalAccel: THREE.Vector3;
  pedalBrake: THREE.Vector3;
}

export interface DeployFrame {
  /** Sequence progress 0..1. */
  p: number;
  /** Which side of the kart (+1 local +X, -1 local -X) he hops off. */
  side: number;
  /** World Y height of the road surface beneath him. */
  roadWorldY: number;
  /** Plant point in sequence progress (mine leaves his hand at this moment). */
  plantAt: number;
  /** Per-vehicle exit geometry (defaults preserve the Robot Champion kart show). */
  geo?: DeployGeometry;
}

/**
 * Where the driver exits, floats/climbs down, plants and returns, in the vehicle
 * body frame (+Z nose, -Z behind; X mirrored by the deploy side). Matched to each
 * vehicle category so nobody teleports: karts jump out, the monster-truck driver
 * climbs down, the bike rider dismounts, the hover pilot lowers out of the hover
 * and the truck driver leaps from the high cab.
 */
export interface DeployGeometry {
  hopX: number;
  hopZ: number;
  /** Hip height above the road at the plant spot. */
  hopDY: number;
  plantX: number;
  plantZ: number;
  plantDY: number;
  arcOut: number;
  arcBack: number;
}

export const DEPLOY_GEOMETRIES: Record<string, DeployGeometry> = {
  kart: { hopX: 1.65, hopZ: -3.85, hopDY: 0.64, plantX: 1.55, plantZ: -4.25, plantDY: 0.16, arcOut: 1.65, arcBack: 1.55 },
  boss: { hopX: 1.65, hopZ: -3.85, hopDY: 0.64, plantX: 1.55, plantZ: -4.25, plantDY: 0.16, arcOut: 1.65, arcBack: 1.55 },
  speedster: { hopX: 1.5, hopZ: -3.3, hopDY: 0.5, plantX: 1.4, plantZ: -3.9, plantDY: 0.14, arcOut: 1.3, arcBack: 1.2 },
  monster: { hopX: 2.15, hopZ: -2.3, hopDY: 0.75, plantX: 2.05, plantZ: -3.1, plantDY: 0.16, arcOut: 0.9, arcBack: 0.85 },
  bike: { hopX: 1.35, hopZ: -1.9, hopDY: 0.55, plantX: 1.25, plantZ: -2.7, plantDY: 0.15, arcOut: 1.15, arcBack: 1.05 },
  truck: { hopX: 1.95, hopZ: -0.7, hopDY: 0.85, plantX: 1.85, plantZ: -1.8, plantDY: 0.16, arcOut: 0.95, arcBack: 0.85 },
  hover: { hopX: 1.8, hopZ: -2.7, hopDY: 0.55, plantX: 1.7, plantZ: -3.5, plantDY: 0.28, arcOut: 0.55, arcBack: 0.5 },
  trike: { hopX: 1.55, hopZ: -3.1, hopDY: 0.55, plantX: 1.45, plantZ: -3.8, plantDY: 0.15, arcOut: 1.35, arcBack: 1.25 },
};

export function deployGeometryFor(kind: string): DeployGeometry {
  return DEPLOY_GEOMETRIES[kind] ?? DEPLOY_GEOMETRIES.kart;
}

/** Double Strike weapon pose: character rises with the weapon out, aiming at `aimYaw`. */
export interface WeaponFrame {
  /** Sequence progress 0..1. */
  p: number;
  /** Aim direction relative to the vehicle nose (radians; + towards local +X). */
  aimYaw: number;
  /** 0..1 recoil spike in the moments after each shot. */
  recoil?: number;
  /** Energy Blast carry: twist round, grab the missile from the rear rack, lift it, hold aim. */
  carry?: boolean;
}

/** One frame of character action (mine deployment and/or weapon pose). */
export interface RigAction {
  deploy?: DeployFrame;
  weapon?: WeaponFrame;
}

export interface DriverRig {
  root: THREE.Group;
  /** Character bone lookup (used for props held in the hand). */
  bone(name: string): THREE.Bone;
  /** Distance in metres from his hips to his seat position (0 when seated). */
  readonly hipFromSeat: number;
  /** Jolts the driver on collisions. strength is roughly the impact speed. */
  reactImpact(strength: number): void;
  update(pose: DriverPose, dt: number, time: number, deploy?: DeployFrame, weapon?: WeaponFrame): void;
  dispose(): void;
}

/** Character size relative to its 1.86-unit standing height. */
const DRIVER_SCALE = 1.16;
const WHEEL_RADIUS = 0.27;

export function createDriverRig(
  style: DriverStyle, anchors: DriverAnchors, palette?: Record<string, number>, build?: Partial<CharacterBuild>,
): DriverRig {
  const c: Character = createCharacter(style === 'human' ? 'hero' : 'zarnok', palette, build);
  const hips = c.bone('Hips');
  const hipRest = hips.position.clone();
  // `build.overall` was applied inside createCharacter; keep the driver scale on top of it.
  const overall = build?.overall ?? 1;
  c.root.scale.multiplyScalar(DRIVER_SCALE / overall);
  c.root.position.copy(anchors.seat).sub(new THREE.Vector3(hipRest.x, hipRest.y, hipRest.z).multiplyScalar(DRIVER_SCALE));
  anchors.frame.add(c.root);

  const sm = { lean: 0, yaw: 0, pitch: 0, headYaw: 0, headPitch: 0, brake: 0, boost: 0, victory: 0, defeat: 0, impact: 0, headBoost: 0, mouth: 0 };
  let blinkAt = 1.5, blink = 0;

  const target = new THREE.Vector3(), pole = new THREE.Vector3();
  const q = new THREE.Quaternion(), qw = new THREE.Quaternion(), m = new THREE.Matrix4(), mRest = new THREE.Matrix4();
  const e = new THREE.Euler();
  const f = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3();
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpD = new THREE.Vector3(), hLocal = new THREE.Vector3();
  let hipFromSeatValue = 0;

  const smooth = (x: number) => { const v = THREE.MathUtils.clamp(x, 0, 1); return v * v * (3 - 2 * v); };

  /** Orientation (in the wheel's frame) that wraps a hand around the rim. */
  const grip = ([1, -1] as const).map((dirSide) => {
    f.set(-dirSide * 0.42, 0.3, 0.86).normalize();
    n.set(-dirSide, 0, -0.45);
    n.addScaledVector(f, -n.dot(f)).normalize();
    s.crossVectors(f, n);
    m.makeBasis(f, n, s);
    const rf = new THREE.Vector3(dirSide, 0, 0), rn = new THREE.Vector3(0, -1, 0);
    mRest.makeBasis(rf, rn, new THREE.Vector3().crossVectors(rf, rn));
    return new THREE.Quaternion().setFromRotationMatrix(m.multiply(mRest.transpose()));
  });

  function hipDistFromSeat(): number {
    const hp = hips.getWorldPosition(tmpA);
    const sp = anchors.frame.localToWorld(tmpB.copy(anchors.seat));
    return hp.distanceTo(sp);
  }

  /**
   * The 1-second Pulse Mine deployment (all in the kart body's local frame: +Z nose, -Z behind).
   *   0 -> plantAt      : hops off the side and behind the kart, rising in an arc.
   *   plantAt .. holdEnd: crouches on the road, planting the mine at his right hand.
   *   holdEnd -> 1      : springs back over the kart into the driver's seat.
   */
  function runDeploy(d: DeployFrame, time: number): void {
    const side = d.side, p = d.p, plantP = d.plantAt;
    const holdEnd = Math.min(0.68, plantP + 0.11);
    const frame = anchors.frame;

    const kroot = anchors.kartRoot.getWorldPosition(tmpA);
    const groundP = frame.worldToLocal(tmpB.set(kroot.x, d.roadWorldY, kroot.z));
    const roadY = groundP.y;

    const geo = d.geo;
    const hpX = side * (geo ? geo.hopX : 1.65), hpY = roadY + (geo ? geo.hopDY : 0.64), hpZ = geo ? geo.hopZ : -3.85;
    const arcOut = geo ? geo.arcOut : 1.65, arcBack = geo ? geo.arcBack : 1.55;
    hLocal.set(anchors.seat.x, anchors.seat.y, anchors.seat.z);
    if (p <= plantP) {
      const u = smooth(p / plantP);
      hLocal.set(
        anchors.seat.x + (hpX - anchors.seat.x) * u,
        anchors.seat.y + (hpY - anchors.seat.y) * u + Math.sin((p / plantP) * Math.PI) * arcOut,
        anchors.seat.z + (hpZ - anchors.seat.z) * u,
      );
    } else if (p <= holdEnd) {
      const u = (p - plantP) / Math.max(0.001, holdEnd - plantP);
      hLocal.set(hpX, hpY - Math.sin(u * Math.PI) * 0.06, hpZ);
    } else {
      const u = (p - holdEnd) / Math.max(0.001, 1 - holdEnd);
      const e = smooth(u);
      hLocal.set(
        hpX + (anchors.seat.x - hpX) * e,
        hpY + (anchors.seat.y - hpY) * e + Math.sin(u * Math.PI) * arcBack,
        hpZ + (anchors.seat.z - hpZ) * e,
      );
    }

    c.reset();
    c.root.position.set(
      hLocal.x - hipRest.x * DRIVER_SCALE,
      hLocal.y - hipRest.y * DRIVER_SCALE,
      hLocal.z - hipRest.z * DRIVER_SCALE,
    );
    const crouch = p < holdEnd ? Math.min(1, smooth((p - 0.14) / 0.25)) : 1 - smooth((p - holdEnd) / 0.2);
    c.bone('Abdomen').rotation.set(0.5 * crouch + 0.15, side * -0.25 * crouch, 0);
    c.bone('Torso').rotation.set(0.28 * crouch, side * -0.12 * crouch, 0);
    c.bone('Head').rotation.set(0.32 * crouch - 0.12, side * -0.35, 0);
    anchors.kartRoot.updateMatrixWorld(true);

    // Legs (IK): tucked in flight, on the asphalt when planting, blended back to pedals.
    const toSeat = smooth((p - (holdEnd + 0.05)) / Math.max(0.05, 0.93 - (holdEnd + 0.05)));
    for (const legSide of [1, -1] as const) {
      const K = legSide > 0 ? 'L' : 'R';
      const pedal = legSide > 0 ? anchors.pedalBrake : anchors.pedalAccel;
      const seatFoot = new THREE.Vector3(pedal.x, pedal.y + 0.09, pedal.z);
      const airFoot = new THREE.Vector3(hLocal.x + legSide * 0.26, hLocal.y - 0.5, hLocal.z - 0.34 + Math.sin(time * 24 + legSide) * 0.12);
      const roadFoot = new THREE.Vector3(hLocal.x + legSide * 0.3, roadY + 0.1, hLocal.z + 0.6);
      const foot = airFoot.lerp(roadFoot, crouch).lerp(seatFoot, toSeat);
      frame.localToWorld(foot);
      frame.localToWorld(pole.set(hLocal.x + legSide * 0.65, hLocal.y + 0.3, hLocal.z + 1.1));
      reach(c.bone(`UpperLeg.${K}`), c.bone(`LowerLeg.${K}`), c.bone(`Foot.${K}`), foot, pole);
      setWorldQuaternion(c.bone(`Foot.${K}`), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0, 0)));
    }

    // Arms (IK): right hand ('R') carries and plants the mine, left hand ('L') balances.
    for (const armSide of [1, -1] as const) {
      const K = armSide > 0 ? 'L' : 'R';
      const wheelLocal = frame.worldToLocal(anchors.wheel.localToWorld(new THREE.Vector3(armSide * WHEEL_RADIUS, 0.03, 0)));
      const hand = new THREE.Vector3();
      if (armSide === -1) {
        const plantSpot = new THREE.Vector3(side * (geo ? geo.plantX : 1.55), roadY + (geo ? geo.plantDY : 0.16), geo ? geo.plantZ : -4.25);
        if (p < plantP) {
          const carrySpot = new THREE.Vector3(hLocal.x - side * 0.3, hLocal.y + 0.25, hLocal.z + 0.35);
          const startMix = smooth(p / 0.16);
          const carry = new THREE.Vector3().lerpVectors(wheelLocal, carrySpot, startMix);
          hand.copy(carry).lerp(plantSpot, smooth((p - 0.14) / Math.max(0.05, plantP - 0.14)));
        } else {
          const back = smooth((p - holdEnd) / Math.max(0.05, 0.95 - holdEnd));
          hand.copy(plantSpot).lerp(wheelLocal, back);
        }
      } else {
        const balance = new THREE.Vector3(hLocal.x + side * 0.75 + 0.55, hLocal.y + 0.5, hLocal.z + 0.2);
        const back = smooth((p - (holdEnd + 0.04)) / Math.max(0.05, 0.96 - (holdEnd + 0.04)));
        hand.copy(balance).lerp(wheelLocal, back);
      }
      frame.localToWorld(hand);
      frame.localToWorld(pole.set(hLocal.x + armSide * 1.4 + side * 0.4, hLocal.y + 0.6, hLocal.z + 0.2));
      reach(c.bone(`UpperArm.${K}`), c.bone(`LowerArm.${K}`), c.bone(`Hand.${K}`), hand, pole);
      curl(c, armSide, 0.5);
    }

    c.face({ blink: 0, lookX: 0, lookY: 0.25, mouth: 0.5, smile: 0.45, brow: -0.9 });
  }

  const rig: DriverRig = {
    root: c.root,
    bone: (name: string) => c.bone(name),
    get hipFromSeat() {
      return hipFromSeatValue;
    },
    reactImpact(strength) {
      sm.impact = Math.min(1, Math.max(sm.impact, strength / 9));
    },
    update(pose, dt, time, deploy, weapon) {
      const k = (rate: number) => 1 - Math.exp(-rate * dt);
      const steer = THREE.MathUtils.clamp(pose.steer, -1, 1);

      if (deploy && deploy.p >= 0 && deploy.p <= 1) {
        runDeploy(deploy, time);
        rig.root.updateMatrixWorld(true);
        hipFromSeatValue = hipDistFromSeat();
        return;
      }
      hipFromSeatValue = 0;
      // Double Strike weapon blend: rises in, holds the aim, settles back down.
      const wp = weapon && weapon.p >= 0 && weapon.p <= 1 ? weapon : null;
      const wBlend = wp ? Math.min(1, Math.max(0, Math.min(smooth(wp.p / 0.16), 1 - smooth((wp.p - 0.8) / 0.16)))) : 0;
      const aimYaw = wp ? wp.aimYaw || 0 : 0;
      const recoil = wp ? Math.max(0, Math.min(1, wp.recoil || 0)) : 0;
      const carry = wp && wp.carry ? 1 : 0;

      sm.brake += (pose.braking - sm.brake) * k(6);
      sm.boost += (pose.boosting - sm.boost) * k(4);
      sm.victory += (pose.victory - sm.victory) * k(3.5);
      sm.defeat += (pose.defeat - sm.defeat) * k(2.5);
      sm.headBoost += (pose.headBoost - sm.headBoost) * k(9);
      sm.impact *= Math.exp(-2.6 * dt);
      sm.lean += (steer * (pose.drifting ? 0.34 : 0.16) - sm.lean) * k(6);
      sm.yaw += (-steer * 0.14 - sm.yaw) * k(6);
      sm.pitch += (sm.brake * 0.2 - sm.boost * 0.13 + sm.impact * 0.24 + sm.defeat * 0.26 - sm.headBoost * 0.16 - sm.victory * 0.08 - sm.pitch) * k(8);
      sm.headYaw += (-steer * (pose.drifting ? 0.68 : 0.4) + Math.sin(time * 0.9) * 0.05 * (1 - pose.speedNorm) - sm.headYaw) * k(5);
      sm.headPitch += (-sm.victory * 0.2 + sm.impact * 0.2 + sm.defeat * 0.42 - sm.headBoost * 0.45 - sm.headPitch) * k(6);

      const breath = Math.sin(time * 2.1) * 0.014;
      const buzz = (pose.speedNorm * 0.006 + sm.boost * 0.012) * Math.sin(time * 43);
      c.reset();
      hips.position.copy(hipRest);
      hips.position.y += buzz * 0.6 + sm.victory * Math.abs(Math.sin(time * 7)) * 0.05;
      hips.position.y += wBlend * 0.52; // standing tall in the vehicle, weapon out
      hips.position.z -= recoil * 0.07;
      hips.rotation.set(-0.1, 0, 0);
      c.bone('Abdomen').rotation.set(0.1 + sm.pitch * 0.4 + buzz - 0.1 * wBlend, sm.yaw * 0.4 + aimYaw * 0.5 * wBlend, sm.lean * 0.4);
      c.bone('Torso').rotation.set(0.08 + sm.pitch * 0.35 + breath - 0.08 * wBlend, sm.yaw * 0.3 + aimYaw * 0.42 * wBlend, sm.lean * 0.35);
      c.bone('Chest').rotation.set(0.05 + sm.pitch * 0.25 - breath - 0.06 * wBlend, sm.yaw * 0.3 + aimYaw * 0.34 * wBlend, sm.lean * 0.25);
      if (carry && wBlend > 0.001) { c.bone('Torso').rotation.y += aimYaw * 0.3 * wBlend; c.bone('Head').rotation.y += aimYaw * 0.25 * wBlend; }
      c.bone('Neck').rotation.set(sm.headPitch * 0.3 - 0.06 - 0.08 * wBlend, sm.headYaw * 0.35 + aimYaw * 0.4 * wBlend, -sm.lean * 0.3);
      c.bone('Head').rotation.set(sm.headPitch * 0.7 - 0.04 + buzz - 0.1 * wBlend, sm.headYaw * 0.65 + aimYaw * 0.5 * wBlend, -sm.lean * 0.45 + sm.victory * Math.sin(time * 5) * 0.1);
      anchors.kartRoot.updateMatrixWorld(true);
      anchors.frame.getWorldQuaternion(q);

      // Legs: feet on the pedals.
      for (const legSide of [1, -1] as const) {
        const K = legSide > 0 ? 'L' : 'R';
        target.copy(legSide > 0 ? anchors.pedalBrake : anchors.pedalAccel);
        target.z += legSide > 0 ? sm.brake * 0.07 : (1 - sm.brake) * 0.03;
        target.y += 0.09;
        if (wBlend > 0.001) {
          tmpB.set(legSide * 0.42, 0.62, 0.55).lerp(target, 1 - wBlend);
          target.copy(tmpB);
        }
        anchors.frame.localToWorld(target);
        anchors.frame.localToWorld(pole.set(legSide * 0.55, 2.2, 0.9));
        reach(c.bone(`UpperLeg.${K}`), c.bone(`LowerLeg.${K}`), c.bone(`Foot.${K}`), target, pole);
        setWorldQuaternion(c.bone(`Foot.${K}`), qw.copy(q).multiply(new THREE.Quaternion().setFromEuler(e.set(-0.5 + (legSide > 0 ? sm.brake : 1 - sm.brake) * 0.2, legSide * 0.12, 0))));
      }

      // Arms: hands stay on the wheel, except for victory pump.
      anchors.wheel.getWorldQuaternion(qw);
      for (const armSide of [1, -1] as const) {
        const K = armSide > 0 ? 'L' : 'R';
        const free = Math.min(1, sm.victory);
        f.set(1, 0, 0).multiplyScalar(armSide).applyQuaternion(grip[armSide > 0 ? 0 : 1]);
        target.set(armSide * WHEEL_RADIUS, 0.03, 0).addScaledVector(f, -0.1);
        anchors.wheel.localToWorld(target);
        if (free > 0.001) {
          const pump = Math.sin(time * 9 + armSide * 0.8) * 0.12;
          pole.set(armSide * 0.46, 2.05 + pump, 0.12);
          target.lerp(anchors.frame.localToWorld(pole), free);
        }
        if (wBlend > 0.001) {
          const reachAmt = armSide < 0 ? 1.12 : 0.78;
          tmpB.set(
            anchors.seat.x + Math.sin(aimYaw) * reachAmt + (armSide > 0 ? -0.18 : 0.16),
            anchors.seat.y + 0.64 + (armSide > 0 ? -0.14 : 0.02) - recoil * 0.04,
            anchors.seat.z + Math.cos(aimYaw) * reachAmt - recoil * 0.12,
          );
          anchors.frame.localToWorld(tmpB);
          target.lerp(tmpB, Math.min(1, wBlend));
        }
        if (carry && wBlend > 0.001 && wp) {
          const grab = smooth(wp.p / 0.3);
          const lift = smooth((wp.p - 0.3) / 0.28);
          const holdY = anchors.seat.y + 0.98 - recoil * 0.1;
          if (armSide < 0) {
            tmpB.set(anchors.seat.x + 0.35, anchors.seat.y + 0.12, anchors.seat.z - 1.5);
            tmpD.set(anchors.seat.x + Math.sin(aimYaw) * 0.5 + 0.16, holdY, anchors.seat.z - 0.35 + Math.cos(aimYaw) * 0.5);
            tmpB.lerp(tmpD, lift);
            anchors.frame.localToWorld(tmpB);
            target.lerp(tmpB, Math.min(1, wBlend * Math.max(grab, lift)));
          } else {
            tmpB.set(anchors.seat.x + Math.sin(aimYaw) * 0.5 - 0.18, holdY - 0.12, anchors.seat.z - 0.35 + Math.cos(aimYaw) * 0.5);
            anchors.frame.localToWorld(tmpB);
            target.lerp(tmpB, Math.min(1, wBlend * lift));
          }
        }
        anchors.frame.localToWorld(pole.set(armSide * 1.0, 0.75 + free * 0.5, -0.15));
        reach(c.bone(`UpperArm.${K}`), c.bone(`LowerArm.${K}`), c.bone(`Hand.${K}`), target, pole);
        if (free < 0.98 && wBlend < 0.5) {
          const hand = c.bone(`Hand.${K}`);
          const loose = hand.quaternion.clone();
          setWorldQuaternion(hand, new THREE.Quaternion().copy(qw).multiply(grip[armSide > 0 ? 0 : 1]));
          hand.quaternion.slerp(loose, free);
        }
        curl(c, armSide, 0.82 + free * 0.18);
      }

      if (time > blinkAt) { blink = 0.16; blinkAt = time + 1.8 + Math.random() * 2.8; }
      blink = Math.max(0, blink - dt);
      const shout = Math.max(sm.victory, sm.headBoost, sm.impact * 0.7, sm.boost * 0.45);
      sm.mouth += (shout - sm.mouth) * k(12);
      c.face({
        blink: Math.max(blink > 0 ? Math.sin((1 - blink / 0.16) * Math.PI) : 0, sm.defeat * 0.35, sm.impact * 0.5),
        lookX: -steer * 0.8 + aimYaw * 0.6 * wBlend,
        lookY: -sm.defeat * 0.7,
        mouth: sm.mouth * (sm.victory > 0.5 ? 0.8 + Math.sin(time * 9) * 0.15 : 1),
        smile: 1 - sm.defeat * 2 - sm.impact * 1.5,
        brow: (style === 'alien' ? -0.7 : 0) + sm.victory * 0.9 + sm.impact * 0.8 - pose.speedNorm * 0.45 - sm.boost * 0.4 + sm.defeat * 0.5,
      });
    },
    dispose() {
      c.dispose();
    },
  };
  return rig;
}
