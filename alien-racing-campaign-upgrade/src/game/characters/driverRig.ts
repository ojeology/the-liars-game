import * as THREE from 'three';
import { Character, createCharacter, curl, reach, setWorldQuaternion } from './character';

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
  /** 0..1 nitro or boost pad active. */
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
}

export interface DriverRig {
  root: THREE.Group;
  /** Character bone lookup (used for props held in the hand). */
  bone(name: string): THREE.Bone;
  /** Distance in metres from his hips to his seat position (0 when seated). */
  readonly hipFromSeat: number;
  /** Jolts the driver on collisions. strength is roughly the impact speed. */
  reactImpact(strength: number): void;
  update(pose: DriverPose, dt: number, time: number, deploy?: DeployFrame): void;
  dispose(): void;
}

/** Character size relative to its 1.86-unit standing height. */
const DRIVER_SCALE = 1.16;
const WHEEL_RADIUS = 0.27;

export function createDriverRig(style: DriverStyle, anchors: DriverAnchors, palette?: Record<string, number>): DriverRig {
  const c: Character = createCharacter(style === 'human' ? 'hero' : 'zarnok', palette);
  const hips = c.bone('Hips');
  const hipRest = hips.position.clone();
  c.root.scale.setScalar(DRIVER_SCALE);
  c.root.position.copy(anchors.seat).sub(new THREE.Vector3(hipRest.x, hipRest.y, hipRest.z).multiplyScalar(DRIVER_SCALE));
  anchors.frame.add(c.root);

  const sm = { lean: 0, yaw: 0, pitch: 0, headYaw: 0, headPitch: 0, brake: 0, boost: 0, victory: 0, defeat: 0, impact: 0, headBoost: 0, mouth: 0 };
  let blinkAt = 1.5, blink = 0;

  const target = new THREE.Vector3(), pole = new THREE.Vector3();
  const q = new THREE.Quaternion(), qw = new THREE.Quaternion(), m = new THREE.Matrix4(), mRest = new THREE.Matrix4();
  const e = new THREE.Euler();
  const f = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3();
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), hLocal = new THREE.Vector3();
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

    const hpX = side * 1.65, hpY = roadY + 0.64, hpZ = -3.85;
    hLocal.set(anchors.seat.x, anchors.seat.y, anchors.seat.z);
    if (p <= plantP) {
      const u = smooth(p / plantP);
      hLocal.set(
        anchors.seat.x + (hpX - anchors.seat.x) * u,
        anchors.seat.y + (hpY - anchors.seat.y) * u + Math.sin((p / plantP) * Math.PI) * 1.65,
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
        hpY + (anchors.seat.y - hpY) * e + Math.sin(u * Math.PI) * 1.55,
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
        const plantSpot = new THREE.Vector3(side * 1.55, roadY + 0.16, -4.25);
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
    update(pose, dt, time, deploy) {
      const k = (rate: number) => 1 - Math.exp(-rate * dt);
      const steer = THREE.MathUtils.clamp(pose.steer, -1, 1);

      if (deploy && deploy.p >= 0 && deploy.p <= 1) {
        runDeploy(deploy, time);
        rig.root.updateMatrixWorld(true);
        hipFromSeatValue = hipDistFromSeat();
        return;
      }
      hipFromSeatValue = 0;

      sm.brake += (pose.braking - sm.brake) * k(6);
      sm.boost += (pose.boosting - sm.boost) * k(4);
      sm.victory += (pose.victory - sm.victory) * k(3.5);
      sm.defeat += (pose.defeat - sm.defeat) * k(2.5);
      sm.headBoost += (pose.headBoost - sm.headBoost) * k(9);
      sm.impact *= Math.exp(-2.6 * dt);
      sm.lean += (steer * (pose.drifting ? 0.26 : 0.13) - sm.lean) * k(6);
      sm.yaw += (-steer * 0.14 - sm.yaw) * k(6);
      sm.pitch += (sm.brake * 0.2 - sm.boost * 0.13 + sm.impact * 0.24 + sm.defeat * 0.26 - sm.headBoost * 0.16 - sm.victory * 0.08 - sm.pitch) * k(8);
      sm.headYaw += (-steer * (pose.drifting ? 0.55 : 0.36) + Math.sin(time * 0.9) * 0.05 * (1 - pose.speedNorm) - sm.headYaw) * k(5);
      sm.headPitch += (-sm.victory * 0.2 + sm.impact * 0.2 + sm.defeat * 0.42 - sm.headBoost * 0.45 - sm.headPitch) * k(6);

      const breath = Math.sin(time * 2.1) * 0.014;
      const buzz = (pose.speedNorm * 0.006 + sm.boost * 0.012) * Math.sin(time * 43);
      c.reset();
      hips.position.copy(hipRest);
      hips.position.y += buzz * 0.6 + sm.victory * Math.abs(Math.sin(time * 7)) * 0.05;
      hips.rotation.set(-0.1, 0, 0);
      c.bone('Abdomen').rotation.set(0.1 + sm.pitch * 0.4 + buzz, sm.yaw * 0.4, sm.lean * 0.4);
      c.bone('Torso').rotation.set(0.08 + sm.pitch * 0.35 + breath, sm.yaw * 0.3, sm.lean * 0.35);
      c.bone('Chest').rotation.set(0.05 + sm.pitch * 0.25 - breath, sm.yaw * 0.3, sm.lean * 0.25);
      c.bone('Neck').rotation.set(sm.headPitch * 0.3 - 0.06, sm.headYaw * 0.35, -sm.lean * 0.3);
      c.bone('Head').rotation.set(sm.headPitch * 0.7 - 0.04 + buzz, sm.headYaw * 0.65, -sm.lean * 0.45 + sm.victory * Math.sin(time * 5) * 0.1);
      anchors.kartRoot.updateMatrixWorld(true);
      anchors.frame.getWorldQuaternion(q);

      // Legs: feet on the pedals.
      for (const legSide of [1, -1] as const) {
        const K = legSide > 0 ? 'L' : 'R';
        target.copy(legSide > 0 ? anchors.pedalBrake : anchors.pedalAccel);
        target.z += legSide > 0 ? sm.brake * 0.07 : (1 - sm.brake) * 0.03;
        target.y += 0.09;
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
        anchors.frame.localToWorld(pole.set(armSide * 1.0, 0.75 + free * 0.5, -0.15));
        reach(c.bone(`UpperArm.${K}`), c.bone(`LowerArm.${K}`), c.bone(`Hand.${K}`), target, pole);
        if (free < 0.98) {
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
        lookX: -steer * 0.8,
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
