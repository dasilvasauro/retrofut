import * as THREE from 'three';
import { CameraPreset } from '../data/types';

export type CameraMode =
  | 'match'
  | 'intro_pan'
  | 'intro_entrance'
  | 'intro_lineups'
  | 'halftime_walkoff'
  | 'free_kick'
  | 'corner'
  | 'throw_in'
  | 'penalty'
  | 'celebration'
  | 'foul_ref'
  | 'replay_free'
  | 'replay_ball'
  | 'replay_scorer';

export interface CameraTargetState {
  ballPos: THREE.Vector3;
  focusPos?: THREE.Vector3;
  aimDir?: THREE.Vector3;
  scorerPos?: THREE.Vector3;
  attackDirX: number;
  cinematicProgress?: number; // 0..1 for intro_pan / intro_entrance / halftime_walkoff
}

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  public preset: CameraPreset = 'wide';
  public mode: CameraMode = 'match';

  public freeTarget = new THREE.Vector3(0, 1.2, 0);
  public freeYaw = 0.6;
  public freePitch = 0.34;
  public freeDist = 13;

  private currentPos = new THREE.Vector3(0, 20, 32);
  private currentLook = new THREE.Vector3(0, 0, 0);

  constructor(aspect: number) {
    // Classic Winning Eleven 2002 narrower telephoto broadcast FOV (36 deg) makes the pitch look truly spacious & realistic!
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.4, 420);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public enterReplay(ballPos: THREE.Vector3): void {
    this.freeTarget.set(ballPos.x, Math.max(1.0, ballPos.y), ballPos.z);
    this.freeYaw = Math.PI * 0.25;
    this.freePitch = 0.32;
    this.freeDist = 14;
    this.mode = 'replay_ball';
  }

  public adjustFreeCamera(dYaw: number, dPitch: number, dDist: number, panX = 0, panZ = 0): void {
    this.freeYaw += dYaw;
    this.freePitch = Math.max(0.08, Math.min(1.38, this.freePitch + dPitch));
    this.freeDist = Math.max(3.5, Math.min(48, this.freeDist + dDist));

    if (panX !== 0 || panZ !== 0) {
      const forward = new THREE.Vector3(-Math.sin(this.freeYaw), 0, -Math.cos(this.freeYaw));
      const right = new THREE.Vector3(Math.cos(this.freeYaw), 0, -Math.sin(this.freeYaw));
      this.freeTarget.addScaledVector(right, panX);
      this.freeTarget.addScaledVector(forward, panZ);
      this.freeTarget.x = Math.max(-55, Math.min(55, this.freeTarget.x));
      this.freeTarget.z = Math.max(-38, Math.min(38, this.freeTarget.z));
    }
  }

  public update(dt: number, target: CameraTargetState): void {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const ball = target.ballPos;
    let lerpSpeed = 5.5;

    if (this.mode === 'intro_pan') {
      // Sweeping panoramic stadium helicopter shot showcasing stands, camera flashes, club smoke & pitch!
      const u = Math.max(0, Math.min(1, target.cinematicProgress ?? 0));
      const angle = -0.85 + u * 1.95;
      const radiusX = 56 - u * 10;
      const radiusZ = 44 - u * 6;
      desiredPos.set(Math.sin(angle) * radiusX, 24 - u * 7, Math.cos(angle) * radiusZ);
      desiredLook.set(Math.sin(angle + 0.35) * 14, 4.5 - u * 2.5, -Math.cos(angle) * 8);
      lerpSpeed = 4.2;
    } else if (this.mode === 'intro_entrance') {
      // 3-Stage Broadcast Tunnel Entrance:
      // 0..0.44: Track both columns marching straight to center pitch;
      // 0.44..0.72: Pull back slightly as teams fan out into horizontal lineup;
      // 0.72..1.00: Glide cleanly across lined-up players waving & warm-up hopping!
      const u = Math.max(0, Math.min(1, target.cinematicProgress ?? 0));
      if (u < 0.44) {
        const p = u / 0.44;
        desiredPos.set(-6.5 + p * 2.5, 2.2 + p * 0.6, 26 - p * 18);
        desiredLook.set(0, 1.35, 22 - p * 18);
      } else if (u < 0.72) {
        const p = (u - 0.44) / 0.28;
        desiredPos.set(-4.0 - p * 9.0, 2.8 + p * 0.6, 8.0 + p * 3.0);
        desiredLook.set(-p * 9.0, 1.4, 2.0 - p * 1.2);
      } else {
        const p = (u - 0.72) / 0.28;
        desiredPos.set(-13 + p * 26, 2.4, 9.2);
        desiredLook.set(-10 + p * 20, 1.4, 0.8);
      }
      lerpSpeed = 4.6;
    } else if (this.mode === 'intro_lineups') {
      // Elevated midfield stadium overview behind Starting XI & Bench broadcast overlays
      const u = Math.max(0, Math.min(1, target.cinematicProgress ?? 0));
      desiredPos.set(-10 + u * 20, 18.5, 34);
      desiredLook.set(0, 2.2, -4);
      lerpSpeed = 3.5;
    } else if (this.mode === 'halftime_walkoff') {
      // Broadcast camera watching all players walk off toward the bottom tunnel at half-time!
      const u = Math.max(0, Math.min(1, target.cinematicProgress ?? 0));
      desiredPos.set(4 - u * 8, 12.5 - u * 3.5, 36 + u * 5);
      desiredLook.set(0, 1.2, 10 + u * 16);
      lerpSpeed = 3.8;
    } else if (this.mode === 'free_kick' && target.aimDir) {
      // Exact Winning Eleven 2002 Free Kick framing (Reference Image 1):
      // Behind kicker showing breathing chest/hands-on-hips, ball, wall, goalkeeper, goal & waving flags!
      const dir = target.aimDir.clone().setY(0).normalize();
      const breathSway = Math.sin(performance.now() * 0.0031) * 0.035;
      desiredPos.copy(ball).addScaledVector(dir, -8.2).add(new THREE.Vector3(0, 2.35 + breathSway, 0));
      desiredLook.copy(ball).addScaledVector(dir, 22).add(new THREE.Vector3(0, 1.35, 0));
      lerpSpeed = 8.0;
    } else if (this.mode === 'corner' && target.aimDir) {
      const dir = target.aimDir.clone().setY(0).normalize();
      desiredPos.copy(ball).addScaledVector(dir, -6.8).add(new THREE.Vector3(0, 3.1, 0));
      desiredLook.copy(ball).addScaledVector(dir, 24).add(new THREE.Vector3(0, 1.3, 0));
      lerpSpeed = 7.5;
    } else if (this.mode === 'throw_in' && target.aimDir) {
      const dir = target.aimDir.clone().setY(0).normalize();
      desiredPos.copy(ball).addScaledVector(dir, -6.2).add(new THREE.Vector3(0, 2.8, 0));
      desiredLook.copy(ball).addScaledVector(dir, 14).add(new THREE.Vector3(0, 1.1, 0));
      lerpSpeed = 8.0;
    } else if (this.mode === 'penalty' && target.aimDir) {
      const dir = target.aimDir.clone().setY(0).normalize();
      desiredPos.copy(ball).addScaledVector(dir, -6.4).add(new THREE.Vector3(0, 1.95, 0));
      desiredLook.copy(ball).addScaledVector(dir, 14).add(new THREE.Vector3(0, 1.2, 0));
      lerpSpeed = 9.0;
    } else if (this.mode === 'celebration' && target.focusPos) {
      const t = performance.now() * 0.00075;
      desiredPos.set(
        target.focusPos.x + Math.cos(t) * 6.2,
        2.3,
        target.focusPos.z + Math.sin(t) * 6.2
      );
      desiredLook.set(target.focusPos.x, 1.25, target.focusPos.z);
      lerpSpeed = 5.0;
    } else if (this.mode === 'foul_ref' && target.focusPos) {
      desiredPos.set(target.focusPos.x + 4.8, 2.4, target.focusPos.z + 6.0);
      desiredLook.set(target.focusPos.x, 1.15, target.focusPos.z);
      lerpSpeed = 6.5;
    } else if (this.mode === 'replay_free' || this.mode === 'replay_ball' || this.mode === 'replay_scorer') {
      if (this.mode === 'replay_ball') {
        this.freeTarget.lerp(new THREE.Vector3(ball.x, Math.max(0.9, ball.y), ball.z), Math.min(1, dt * 8));
      } else if (this.mode === 'replay_scorer' && target.scorerPos) {
        this.freeTarget.lerp(new THREE.Vector3(target.scorerPos.x, 1.2, target.scorerPos.z), Math.min(1, dt * 8));
      }
      const horiz = Math.cos(this.freePitch) * this.freeDist;
      desiredPos.set(
        this.freeTarget.x + Math.sin(this.freeYaw) * horiz,
        Math.max(0.75, this.freeTarget.y + Math.sin(this.freePitch) * this.freeDist),
        this.freeTarget.z + Math.cos(this.freeYaw) * horiz
      );
      desiredLook.copy(this.freeTarget);
      lerpSpeed = 14;
    } else {
      // Authentic Winning Eleven 2002 spacious broadcast pitch camera proportions (Reference Image 3)
      const bx = Math.max(-44, Math.min(44, ball.x));
      const bz = Math.max(-25, Math.min(25, ball.z));
      switch (this.preset) {
        case 'wide':
          desiredPos.set(bx * 0.88, 23.5, 37.5 + bz * 0.48);
          desiredLook.set(bx * 0.96, 0.7, bz * 0.68);
          break;
        case 'dynamic_wide':
          desiredPos.set(bx * 0.92 - target.attackDirX * 3.5, 19.0, 30.5 + bz * 0.52);
          desiredLook.set(bx + target.attackDirX * 3.2, 0.7, bz * 0.74);
          break;
        case 'long':
          desiredPos.set(bx * 0.8, 30.0, 46.0 + bz * 0.38);
          desiredLook.set(bx * 0.9, 0.5, bz * 0.55);
          break;
        case 'broadcast':
          desiredPos.set(bx * 0.45, 26.5, 44.0);
          desiredLook.set(bx * 0.98, 0.85, bz * 0.78);
          break;
        case 'vertical':
          desiredPos.set(bx - target.attackDirX * 28, 21.5, bz * 0.65);
          desiredLook.set(bx + target.attackDirX * 14, 0.9, bz * 0.75);
          break;
        case 'end_to_end':
          desiredPos.set(-target.attackDirX * 58, 23.0, bz * 0.42);
          desiredLook.set(bx * 0.75, 0.9, bz * 0.6);
          break;
      }
    }

    const alpha = 1 - Math.exp(-lerpSpeed * Math.min(dt, 0.08));
    this.currentPos.lerp(desiredPos, alpha);
    this.currentLook.lerp(desiredLook, alpha);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }
}
