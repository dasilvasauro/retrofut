import * as THREE from 'three';

export interface BonePose {
  hipsY: number;
  hipsRotX: number;
  hipsRotY: number;
  hipsRotZ: number;

  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  torsoScaleX: number;
  torsoScaleY: number;
  torsoScaleZ: number;

  headRotX: number;
  headRotY: number;
  headRotZ: number;

  lShX: number; lShY: number; lShZ: number;
  rShX: number; rShY: number; rShZ: number;
  lElX: number; lElZ: number;
  rElX: number; rElZ: number;

  lHipX: number; lHipY: number; lHipZ: number;
  rHipX: number; rHipY: number; rHipZ: number;
  lKneeX: number;
  rKneeX: number;
  lAnkleX: number;
  rAnkleX: number;
}

export type TeammateGesture = 'none' | 'point_right' | 'point_left' | 'call_ball' | 'direct_line';

export function createNeutralPose(): BonePose {
  return {
    hipsY: 0.93,
    hipsRotX: 0, hipsRotY: 0, hipsRotZ: 0,
    torsoRotX: 0.06, torsoRotY: 0, torsoRotZ: 0,
    torsoScaleX: 1, torsoScaleY: 1, torsoScaleZ: 1,
    headRotX: 0, headRotY: 0, headRotZ: 0,
    lShX: 0.05, lShY: 0, lShZ: 0.16,
    rShX: 0.05, rShY: 0, rShZ: -0.16,
    lElX: -0.26, lElZ: 0,
    rElX: -0.26, rElZ: 0,
    lHipX: -0.05, lHipY: 0, lHipZ: 0.06,
    rHipX: -0.05, rHipY: 0, rHipZ: -0.06,
    lKneeX: 0.1,
    rKneeX: 0.1,
    lAnkleX: 0,
    rAnkleX: 0,
  };
}

const BONE_KEYS = Object.keys(createNeutralPose()) as (keyof BonePose)[];

// Frame-rate independent exponential smoothing (eliminates robotic pops between clips!)
export function dampPose(current: BonePose, target: BonePose, lambda: number, dt: number): void {
  const alpha = 1 - Math.exp(-lambda * Math.min(dt, 0.06));
  for (let i = 0; i < BONE_KEYS.length; i++) {
    const k = BONE_KEYS[i];
    current[k] += (target[k] - current[k]) * alpha;
  }
}

// ============================================================================
// 60FPS KEYFRAME CLIP SYSTEM (authored at 60Hz, sampled cleanly at 30FPS!)
// Every action clip has explicit Beginning -> Middle -> End keyframes with Hermite easing.
// ============================================================================

export interface PoseKeyframe {
  frame: number; // Frame index at 60 FPS
  pose: Partial<BonePose>;
}

export interface AnimationClip60 {
  totalFrames: number; // Total duration in 60 FPS frames
  loop: boolean;
  keyframes: PoseKeyframe[];
}

function smoothHermite(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

// Evaluate a 60FPS-authored keyframe clip at normalized progress t in [0..1]
export function sampleClip60(out: BonePose, clip: AnimationClip60, normalizedT: number, mirrorX = false): void {
  const base = createNeutralPose();
  const clampedT = clip.loop
    ? ((normalizedT % 1) + 1) % 1
    : Math.max(0, Math.min(1, normalizedT));
  const f = clampedT * clip.totalFrames;

  const kfs = clip.keyframes;
  let k0 = kfs[0];
  let k1 = kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    if (f >= kfs[i].frame && f <= kfs[i + 1].frame) {
      k0 = kfs[i];
      k1 = kfs[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, k1.frame - k0.frame);
  const u = smoothHermite((f - k0.frame) / span);

  for (let i = 0; i < BONE_KEYS.length; i++) {
    const key = BONE_KEYS[i];
    const v0 = k0.pose[key] ?? base[key];
    const v1 = k1.pose[key] ?? base[key];
    out[key] = v0 + (v1 - v0) * u;
  }

  if (mirrorX) {
    // Mirror left/right limbs & lateral rotations cleanly!
    out.hipsRotY = -out.hipsRotY;
    out.hipsRotZ = -out.hipsRotZ;
    out.torsoRotY = -out.torsoRotY;
    out.torsoRotZ = -out.torsoRotZ;
    out.headRotY = -out.headRotY;
    out.headRotZ = -out.headRotZ;

    const lShX = out.lShX, lShY = out.lShY, lShZ = out.lShZ;
    out.lShX = out.rShX; out.lShY = -out.rShY; out.lShZ = -out.rShZ;
    out.rShX = lShX; out.rShY = -lShY; out.rShZ = -lShZ;

    const lElX = out.lElX, lElZ = out.lElZ;
    out.lElX = out.rElX; out.lElZ = -out.rElZ;
    out.rElX = lElX; out.rElZ = -lElZ;

    const lHipX = out.lHipX, lHipY = out.lHipY, lHipZ = out.lHipZ;
    out.lHipX = out.rHipX; out.lHipY = -out.rHipY; out.lHipZ = -out.rHipZ;
    out.rHipX = lHipX; out.rHipY = -lHipY; out.rHipZ = -lHipZ;

    const lKnee = out.lKneeX; out.lKneeX = out.rKneeX; out.rKneeX = lKnee;
    const lAnk = out.lAnkleX; out.lAnkleX = out.rAnkleX; out.rAnkleX = lAnk;
  }
}

// ============================================================================
// 1. 60FPS ATHLETIC RUNNING CYCLE (8-keyframe biomechanical gait loop)
// Contact -> Down -> Push-off -> Flight -> Opposite Contact -> Down -> Push-off -> Flight
// ============================================================================
const CLIP_RUN_CYCLE_60: AnimationClip60 = {
  totalFrames: 48, // 0.80s full 2-step stride at jog; scaled dynamically by speed!
  loop: true,
  keyframes: [
    // Frame 0: Left foot heel/midfoot strike ahead, right arm swings forward
    {
      frame: 0,
      pose: {
        hipsY: 0.91, hipsRotX: 0.08, hipsRotY: 0.14, hipsRotZ: 0.04,
        torsoRotX: 0.16, torsoRotY: -0.18, torsoRotZ: -0.03,
        lHipX: -0.68, lKneeX: 0.24, lAnkleX: -0.14,
        rHipX: 0.56, rKneeX: 0.95, rAnkleX: 0.28,
        lShX: 0.52, lShY: -0.1, lShZ: 0.18, lElX: -1.12,
        rShX: -0.62, rShY: 0.1, rShZ: -0.18, rElX: -1.28,
      },
    },
    // Frame 6: Left stance compression (lowest CoM, knee absorbs impact, right leg folds through)
    {
      frame: 6,
      pose: {
        hipsY: 0.875, hipsRotX: 0.10, hipsRotY: 0.05, hipsRotZ: 0.05,
        torsoRotX: 0.18, torsoRotY: -0.07, torsoRotZ: -0.04,
        lHipX: -0.22, lKneeX: 0.42, lAnkleX: 0.06,
        rHipX: 0.08, rKneeX: 1.48, rAnkleX: -0.18,
        lShX: 0.22, lShY: -0.04, lShZ: 0.20, lElX: -1.04,
        rShX: -0.22, rShY: 0.04, rShZ: -0.20, rElX: -1.10,
      },
    },
    // Frame 12: Left toe push-off & right high-knee drive forward!
    {
      frame: 12,
      pose: {
        hipsY: 0.945, hipsRotX: 0.09, hipsRotY: -0.08, hipsRotZ: -0.02,
        torsoRotX: 0.17, torsoRotY: 0.10, torsoRotZ: 0.02,
        lHipX: 0.44, lKneeX: 0.28, lAnkleX: 0.36,
        rHipX: -0.58, rKneeX: 1.18, rAnkleX: -0.22,
        lShX: -0.34, lShY: 0.06, lShZ: 0.19, lElX: -1.22,
        rShX: 0.32, rShY: -0.06, rShZ: -0.19, rElX: -1.05,
      },
    },
    // Frame 18: Mid-flight peak before right foot strike
    {
      frame: 18,
      pose: {
        hipsY: 0.975, hipsRotX: 0.08, hipsRotY: -0.13, hipsRotZ: -0.03,
        torsoRotX: 0.16, torsoRotY: 0.16, torsoRotZ: 0.03,
        lHipX: 0.64, lKneeX: 0.78, lAnkleX: 0.32,
        rHipX: -0.78, rKneeX: 0.56, rAnkleX: -0.18,
        lShX: -0.58, lShY: 0.1, lShZ: 0.18, lElX: -1.28,
        rShX: 0.48, rShY: -0.1, rShZ: -0.18, rElX: -1.12,
      },
    },
    // Frame 24: Right foot strike ahead, left arm swings forward
    {
      frame: 24,
      pose: {
        hipsY: 0.91, hipsRotX: 0.08, hipsRotY: -0.14, hipsRotZ: -0.04,
        torsoRotX: 0.16, torsoRotY: 0.18, torsoRotZ: 0.03,
        rHipX: -0.68, rKneeX: 0.24, rAnkleX: -0.14,
        lHipX: 0.56, lKneeX: 0.95, lAnkleX: 0.28,
        rShX: 0.52, rShY: 0.1, rShZ: -0.18, rElX: -1.12,
        lShX: -0.62, lShY: -0.1, lShZ: 0.18, lElX: -1.28,
      },
    },
    // Frame 30: Right stance compression
    {
      frame: 30,
      pose: {
        hipsY: 0.875, hipsRotX: 0.10, hipsRotY: -0.05, hipsRotZ: -0.05,
        torsoRotX: 0.18, torsoRotY: 0.07, torsoRotZ: 0.04,
        rHipX: -0.22, rKneeX: 0.42, rAnkleX: 0.06,
        lHipX: 0.08, lKneeX: 1.48, lAnkleX: -0.18,
        rShX: 0.22, rShY: 0.04, rShZ: -0.20, rElX: -1.04,
        lShX: -0.22, lShY: -0.04, lShZ: 0.20, lElX: -1.10,
      },
    },
    // Frame 36: Right toe push-off & left high-knee drive
    {
      frame: 36,
      pose: {
        hipsY: 0.945, hipsRotX: 0.09, hipsRotY: 0.08, hipsRotZ: 0.02,
        torsoRotX: 0.17, torsoRotY: -0.10, torsoRotZ: -0.02,
        rHipX: 0.44, rKneeX: 0.28, rAnkleX: 0.36,
        lHipX: -0.58, lKneeX: 1.18, lAnkleX: -0.22,
        rShX: -0.34, rShY: -0.06, rShZ: -0.19, rElX: -1.22,
        lShX: 0.32, lShY: 0.06, lShZ: 0.19, lElX: -1.05,
      },
    },
    // Frame 42: Mid-flight peak before left strike
    {
      frame: 42,
      pose: {
        hipsY: 0.975, hipsRotX: 0.08, hipsRotY: 0.13, hipsRotZ: 0.03,
        torsoRotX: 0.16, torsoRotY: -0.16, torsoRotZ: -0.03,
        rHipX: 0.64, rKneeX: 0.78, rAnkleX: 0.32,
        lHipX: -0.78, lKneeX: 0.56, lAnkleX: -0.18,
        rShX: -0.58, rShY: -0.1, rShZ: -0.18, rElX: -1.28,
        lShX: 0.48, lShY: 0.1, lShZ: 0.18, lElX: -1.12,
      },
    },
    // Frame 48: Seamless loop closure (= Frame 0)
    {
      frame: 48,
      pose: {
        hipsY: 0.91, hipsRotX: 0.08, hipsRotY: 0.14, hipsRotZ: 0.04,
        torsoRotX: 0.16, torsoRotY: -0.18, torsoRotZ: -0.03,
        lHipX: -0.68, lKneeX: 0.24, lAnkleX: -0.14,
        rHipX: 0.56, rKneeX: 0.95, rAnkleX: 0.28,
        lShX: 0.52, lShY: -0.1, lShZ: 0.18, lElX: -1.12,
        rShX: -0.62, rShY: 0.1, rShZ: -0.18, rElX: -1.28,
      },
    },
  ],
};

// ============================================================================
// 2. GOALKEEPER ATHLETIC LATERAL DIVE (60 frames @ 60FPS = 1.00s)
// Refined 7-keyframe spring arc: Ready -> Deep Coil & Step -> Explosive Push-Off ->
// Mid-Air Full Extension (facing ball!) -> Fingertip Peak -> Soft Hip/Forearm Slide -> Roll to Get-Up!
// Authored for LEFT dive (head & hands extend toward local +X); mirrored cleanly for RIGHT dive (-X)!
// ============================================================================
export const CLIP_GK_DIVE_60: AnimationClip60 = {
  totalFrames: 60,
  loop: false,
  keyframes: [
    // Frame 0: Standing athletic GK ready stance
    {
      frame: 0,
      pose: {
        hipsY: 0.82, hipsRotX: 0.04, hipsRotY: 0, hipsRotZ: 0,
        torsoRotX: 0.24, torsoRotY: 0, torsoRotZ: 0, headRotX: -0.18, headRotZ: 0,
        lHipX: -0.34, lHipZ: 0.22, lKneeX: 0.64, lAnkleX: -0.22,
        rHipX: -0.34, rHipZ: -0.22, rKneeX: 0.64, rAnkleX: -0.22,
        lShX: -0.55, lShZ: 0.42, lElX: -0.78,
        rShX: -0.55, rShZ: -0.42, rElX: -0.78,
      },
    },
    // Frame 7: Quick crossover/power step + deep knee coil toward dive side (+X)!
    {
      frame: 7,
      pose: {
        hipsY: 0.62, hipsRotX: 0.14, hipsRotY: 0.22, hipsRotZ: -0.38,
        torsoRotX: 0.30, torsoRotY: -0.14, torsoRotZ: -0.18, headRotX: -0.16, headRotZ: 0.24,
        lHipX: -0.64, lHipZ: 0.38, lKneeX: 1.12, lAnkleX: -0.38,
        rHipX: -0.16, rHipZ: -0.38, rKneeX: 0.42, rAnkleX: 0.34,
        lShX: -1.10, lShZ: 0.72, lElX: -0.76,
        rShX: -0.82, rShZ: 0.28, rElX: -0.92,
      },
    },
    // Frame 16: Explosive spring push-off! Trailing right leg drives straight, body launches UP & sideways!
    {
      frame: 16,
      pose: {
        hipsY: 1.04, hipsRotX: 0.08, hipsRotY: 0.14, hipsRotZ: -0.98,
        torsoRotX: 0.12, torsoRotY: -0.10, torsoRotZ: -0.20, headRotX: -0.12, headRotZ: 0.42,
        lHipX: -0.32, lHipZ: 0.22, lKneeX: 0.56, lAnkleX: 0.14,
        rHipX: 0.26, rHipZ: -0.14, rKneeX: 0.12, rAnkleX: 0.44,
        lShX: -2.35, lShZ: 0.28, lElX: -0.16,
        rShX: -2.18, rShZ: 0.18, rElX: -0.26,
      },
    },
    // Frame 28: Peak airborne full stretch! Chest faces shooter, both gloved hands at maximum fingertip reach!
    {
      frame: 28,
      pose: {
        hipsY: 0.96, hipsRotX: 0.06, hipsRotY: 0.08, hipsRotZ: -1.44,
        torsoRotX: 0.06, torsoRotY: -0.06, torsoRotZ: -0.16, headRotX: -0.08, headRotZ: 0.50,
        lHipX: -0.24, lHipZ: 0.14, lKneeX: 0.42, lAnkleX: 0.22,
        rHipX: 0.22, rHipZ: -0.06, rKneeX: 0.18, rAnkleX: 0.38,
        lShX: -2.86, lShZ: 0.14, lElX: -0.06,
        rShX: -2.74, rShZ: 0.10, rElX: -0.10,
      },
    },
    // Frame 39: Descent toward turf, arms still extending cleanly to parry/secure ball!
    {
      frame: 39,
      pose: {
        hipsY: 0.58, hipsRotX: 0.14, hipsRotY: 0.06, hipsRotZ: -1.52,
        torsoRotX: 0.12, torsoRotZ: -0.12, headRotX: -0.02, headRotZ: 0.44,
        lHipX: -0.36, lHipZ: 0.16, lKneeX: 0.64, lAnkleX: 0.18,
        rHipX: 0.08, rHipZ: -0.08, rKneeX: 0.34, rAnkleX: 0.26,
        lShX: -2.42, lShZ: 0.22, lElX: -0.28,
        rShX: -2.18, rShZ: 0.06, rElX: -0.44,
      },
    },
    // Frame 49: Cushioned hip/ribs landing & grass slide (lower forearm absorbs ground impact!)
    {
      frame: 49,
      pose: {
        hipsY: 0.27, hipsRotX: 0.24, hipsRotY: 0.04, hipsRotZ: -1.56,
        torsoRotX: 0.18, torsoRotZ: -0.06, headRotX: 0.08, headRotZ: 0.34,
        lHipX: -0.44, lHipZ: 0.14, lKneeX: 0.86, lAnkleX: 0.12,
        rHipX: -0.16, rHipZ: -0.08, rKneeX: 0.62, rAnkleX: 0.14,
        lShX: -1.72, lShZ: 0.28, lElX: -0.72,
        rShX: -1.42, rShZ: -0.12, rElX: -0.96,
      },
    },
    // Frame 60: Roll smoothly onto chest/knees ready to push off grass in CLIP_GET_UP_60!
    {
      frame: 60,
      pose: {
        hipsY: 0.24, hipsRotX: -1.18, hipsRotY: 0, hipsRotZ: -0.38,
        torsoRotX: 0.48, torsoRotZ: 0, headRotX: -0.12, headRotZ: 0,
        lHipX: -0.78, lHipZ: 0.16, lKneeX: 1.46, lAnkleX: 0.1,
        rHipX: -0.45, rHipZ: -0.14, rKneeX: 1.15, rAnkleX: 0.1,
        lShX: -1.25, lShZ: 0.36, lElX: -0.42,
        rShX: -1.25, rShZ: -0.36, rElX: -0.42,
      },
    },
  ],
};

// ============================================================================
// 3. GOALKEEPER DROP-KICK / PUNT (58 frames @ 60FPS = 0.96s)
// Hold Ball -> Step & Extend Hands -> Drop Ball (t=0.28) -> Wind-Up -> VOLLEY KICK (t=0.55) -> Follow-Through!
// ============================================================================
export const CLIP_GK_PUNT_60: AnimationClip60 = {
  totalFrames: 58,
  loop: false,
  keyframes: [
    // Frame 0: Holding ball securely against chest
    {
      frame: 0,
      pose: {
        hipsY: 0.92, torsoRotX: 0.08,
        lShX: -0.68, lShY: -0.25, lShZ: 0.22, lElX: -1.05, lElZ: -0.45,
        rShX: -0.68, rShY: 0.25, rShZ: -0.22, rElX: -1.05, rElZ: 0.45,
        lHipX: -0.18, lKneeX: 0.28, rHipX: 0.14, rKneeX: 0.24,
      },
    },
    // Frame 13: Stride forward, arms reach forward holding ball out in front before release!
    {
      frame: 13,
      pose: {
        hipsY: 0.90, hipsRotY: -0.12, torsoRotX: 0.16, torsoRotY: 0.10,
        lShX: -1.16, lShY: -0.16, lShZ: 0.14, lElX: -0.32, lElZ: -0.20,
        rShX: -1.16, rShY: 0.16, rShZ: -0.14, rElX: -0.32, rElZ: 0.20,
        lHipX: -0.44, lKneeX: 0.32, rHipX: 0.38, rKneeX: 0.48,
      },
    },
    // Frame 21: Hands release the ball and swing outward; plant foot locks in!
    {
      frame: 21,
      pose: {
        hipsY: 0.88, hipsRotY: -0.22, torsoRotX: 0.12, torsoRotY: 0.22, torsoRotZ: 0.08,
        lShX: -0.82, lShZ: 0.65, lElX: -0.35,
        rShX: -0.35, rShZ: -0.58, rElX: -0.42,
        lHipX: -0.26, lKneeX: 0.38, rHipX: 0.78, rKneeX: 1.12,
      },
    },
    // Frame 29: Maximum kicking leg backswing right as ball drops to knee height!
    {
      frame: 29,
      pose: {
        hipsY: 0.87, hipsRotY: -0.28, torsoRotX: -0.08, torsoRotY: 0.34, torsoRotZ: 0.14,
        lShX: -0.68, lShZ: 0.92, lElX: -0.45,
        rShX: 0.54, rShZ: -0.52, rElX: -0.52,
        lHipX: 0.12, lKneeX: 0.36, rHipX: 1.18, rKneeX: 1.42, rAnkleX: 0.32,
      },
    },
    // Frame 34: VOLLEY IMPACT! Boot strikes falling ball cleanly at foot height!
    {
      frame: 34,
      pose: {
        hipsY: 0.94, hipsRotY: 0.24, torsoRotX: -0.14, torsoRotY: -0.26, torsoRotZ: 0.22,
        lShX: 0.38, lShZ: 0.96, lElX: -0.42,
        rShX: -0.86, rShZ: -0.45, rElX: -0.56,
        lHipX: 0.24, lKneeX: 0.18, rHipX: -1.42, rKneeX: 0.14, rAnkleX: 0.48,
      },
    },
    // Frame 44: High follow-through arc & athletic deceleration
    {
      frame: 44,
      pose: {
        hipsY: 0.97, hipsRotY: 0.30, torsoRotX: -0.20, torsoRotY: -0.32, torsoRotZ: 0.16,
        lShX: 0.42, lShZ: 0.74, lElX: -0.52,
        rShX: -0.72, rShZ: -0.42, rElX: -0.68,
        lHipX: 0.18, lKneeX: 0.22, rHipX: -1.52, rKneeX: 0.28, rAnkleX: 0.28,
      },
    },
    // Frame 58: Foot plants cleanly back down into balanced GK stance
    {
      frame: 58,
      pose: {
        hipsY: 0.86, torsoRotX: 0.18,
        lShX: -0.42, lShZ: 0.36, lElX: -0.65,
        rShX: -0.42, rShZ: -0.36, rElX: -0.65,
        lHipX: -0.22, lHipZ: 0.16, lKneeX: 0.44,
        rHipX: -0.22, rHipZ: -0.16, rKneeX: 0.44,
      },
    },
  ],
};

// ============================================================================
// 4. GET UP FROM GRASS (46 frames @ 60FPS = 0.76s)
// ============================================================================
export const CLIP_GET_UP_60: AnimationClip60 = {
  totalFrames: 46,
  loop: false,
  keyframes: [
    {
      frame: 0,
      pose: {
        hipsY: 0.22, hipsRotX: -1.42, torsoRotX: 0.52,
        lShX: -1.28, lShZ: 0.38, lElX: -0.36,
        rShX: -1.28, rShZ: -0.38, rElX: -0.36,
        lHipX: -0.88, lKneeX: 1.58, rHipX: -0.42, rKneeX: 1.12,
      },
    },
    {
      frame: 16,
      pose: {
        hipsY: 0.46, hipsRotX: -0.78, torsoRotX: 0.62,
        lShX: -1.12, lShZ: 0.32, lElX: -0.25,
        rShX: -1.12, rShZ: -0.32, rElX: -0.25,
        lHipX: -1.05, lKneeX: 1.65, rHipX: -0.35, rKneeX: 1.05,
      },
    },
    {
      frame: 30,
      pose: {
        hipsY: 0.72, hipsRotX: -0.22, torsoRotX: 0.42,
        lShX: -0.48, lShZ: 0.34, lElX: -0.52,
        rShX: -0.48, rShZ: -0.34, rElX: -0.52,
        lHipX: -0.58, lKneeX: 0.96, rHipX: -0.22, rKneeX: 0.54,
      },
    },
    {
      frame: 46,
      pose: {
        hipsY: 0.92, hipsRotX: 0, torsoRotX: 0.08,
        lShX: 0.04, lShZ: 0.18, lElX: -0.28,
        rShX: 0.04, rShZ: -0.18, rElX: -0.28,
        lHipX: -0.08, lKneeX: 0.16, rHipX: -0.08, rKneeX: 0.16,
      },
    },
  ],
};

// ============================================================================
// 5. SHOOT & PASS & STEAL LUNGE (60FPS Start -> Middle -> End clips!)
// ============================================================================
export const CLIP_SHOOT_60: AnimationClip60 = {
  totalFrames: 28,
  loop: false,
  keyframes: [
    {
      frame: 0,
      pose: {
        hipsY: 0.90, torsoRotX: 0.12,
        lHipX: -0.32, lKneeX: 0.38, rHipX: 0.35, rKneeX: 0.65,
        lShX: -0.42, lShZ: 0.48, lElX: -0.65, rShX: 0.28, rShZ: -0.36, rElX: -0.65,
      },
    },
    {
      frame: 9, // Wind-up coil
      pose: {
        hipsY: 0.87, hipsRotY: -0.26, torsoRotX: -0.08, torsoRotY: 0.34, torsoRotZ: 0.14,
        lHipX: -0.12, lKneeX: 0.42, rHipX: 1.18, rKneeX: 1.38, rAnkleX: 0.25,
        lShX: -0.64, lShZ: 0.88, lElX: -0.48, rShX: 0.56, rShZ: -0.46, rElX: -0.58,
      },
    },
    {
      frame: 16, // Crisp strike impact
      pose: {
        hipsY: 0.94, hipsRotY: 0.26, torsoRotX: 0.20, torsoRotY: -0.28, torsoRotZ: 0.20,
        lHipX: 0.24, lKneeX: 0.26, rHipX: -1.38, rKneeX: 0.14, rAnkleX: 0.46,
        lShX: 0.36, lShZ: 0.94, lElX: -0.46, rShX: -0.76, rShZ: -0.44, rElX: -0.52,
      },
    },
    {
      frame: 28, // Follow-through recovery
      pose: {
        hipsY: 0.92, torsoRotX: 0.12,
        lHipX: -0.08, lKneeX: 0.18, rHipX: -0.22, rKneeX: 0.32,
        lShX: 0.08, lShZ: 0.24, lElX: -0.42, rShX: -0.12, rShZ: -0.24, rElX: -0.42,
      },
    },
  ],
};

export const CLIP_PASS_60: AnimationClip60 = {
  totalFrames: 24,
  loop: false,
  keyframes: [
    {
      frame: 0,
      pose: {
        hipsY: 0.91, torsoRotX: 0.14,
        lHipX: -0.22, lKneeX: 0.30, rHipX: 0.28, rKneeX: 0.55,
        lShX: -0.28, lShZ: 0.42, lElX: -0.58, rShX: 0.24, rShZ: -0.32, rElX: -0.58,
      },
    },
    {
      frame: 7, // Open hip & draw back inside foot
      pose: {
        hipsY: 0.89, hipsRotY: -0.24, torsoRotX: 0.14, torsoRotY: 0.26, torsoRotZ: 0.10,
        lHipX: -0.05, lKneeX: 0.36, rHipX: 0.62, rHipY: -0.38, rKneeX: 0.92,
        lShX: -0.42, lShZ: 0.68, lElX: -0.58, rShX: 0.36, rShZ: -0.38, rElX: -0.55,
      },
    },
    {
      frame: 14, // Crisp side-foot follow-through
      pose: {
        hipsY: 0.91, hipsRotY: 0.16, torsoRotX: 0.16, torsoRotY: -0.16, torsoRotZ: 0.12,
        lHipX: 0.18, lKneeX: 0.28, rHipX: -0.98, rHipY: -0.32, rKneeX: 0.22,
        lShX: 0.22, lShZ: 0.66, lElX: -0.52, rShX: -0.42, rShZ: -0.36, rElX: -0.54,
      },
    },
    {
      frame: 24,
      pose: {
        hipsY: 0.92, torsoRotX: 0.10,
        lHipX: -0.06, lKneeX: 0.18, rHipX: -0.14, rKneeX: 0.24,
        lShX: 0.06, lShZ: 0.22, lElX: -0.38, rShX: -0.08, rShZ: -0.22, rElX: -0.38,
      },
    },
  ],
};

export const CLIP_STEAL_LUNGE_60: AnimationClip60 = {
  totalFrames: 24,
  loop: false,
  keyframes: [
    {
      frame: 0,
      pose: {
        hipsY: 0.86, torsoRotX: 0.22,
        lHipX: -0.28, lKneeX: 0.48, rHipX: -0.22, rKneeX: 0.44,
        lShX: -0.36, lShZ: 0.48, lElX: -0.62, rShX: -0.36, rShZ: -0.48, rElX: -0.62,
      },
    },
    {
      frame: 10, // Deep athletic standing poke-tackle reach
      pose: {
        hipsY: 0.74, hipsRotY: -0.38, torsoRotX: 0.34, torsoRotY: 0.32,
        lHipX: 0.46, lKneeX: 0.76, rHipX: -1.04, rKneeX: 0.22,
        lShX: -0.46, lShZ: 0.84, lElX: -0.52, rShX: 0.42, rShZ: -0.62, rElX: -0.48,
      },
    },
    {
      frame: 24,
      pose: {
        hipsY: 0.90, torsoRotX: 0.14,
        lHipX: -0.12, lKneeX: 0.24, rHipX: -0.16, rKneeX: 0.26,
        lShX: 0.02, lShZ: 0.26, lElX: -0.42, rShX: 0.02, rShZ: -0.26, rElX: -0.42,
      },
    },
  ],
};

export interface LocomotionParams {
  speedNorm: number; // 0 = still, 0.45 = jog, 1.0 = full dash
  turnRate: number; // rad/s angular velocity (drives realistic banking into turns!)
  isSprinting: boolean;
  isDribbling: boolean;
  isPressing: boolean;
  phase: number; // Radians (2*PI = 1 full 2-step stride cycle)
  headYaw: number; // -0.9..0.9 rad
  headPitch: number; // -0.35..0.35 rad
}

const tempRunPose = createNeutralPose();

// Compute smooth, biomechanical 60FPS-keyframed locomotion blending idle -> walk -> jog -> sprint!
export function computeLocomotionPose(out: BonePose, p: LocomotionParams): void {
  const spd = Math.max(0, Math.min(1.2, p.speedNorm));
  const moveBlend = Math.min(1, spd * 1.95);
  const sprintBlend = p.isSprinting ? Math.max(0, Math.min(1, (spd - 0.55) / 0.45)) : 0;
  const bank = Math.max(-0.32, Math.min(0.32, p.turnRate * 0.13 * moveBlend));

  // Sample our 60FPS 8-keyframe biomechanical running cycle!
  const cycleNorm = ((p.phase / (Math.PI * 2)) % 1 + 1) % 1;
  sampleClip60(tempRunPose, CLIP_RUN_CYCLE_60, cycleNorm, false);

  // Amplitude scaling: gentle walk at low speed, full driving stride at sprint!
  const strideScale = (0.42 + spd * 0.52 + sprintBlend * 0.18) * moveBlend;
  const armScale = (0.38 + spd * 0.58 + sprintBlend * 0.20) * moveBlend;
  const breathe = Math.sin(p.phase * 0.35) * (1 - moveBlend * 0.65);

  const crouchOffset = p.isPressing ? -0.10 : p.isDribbling ? -0.04 : 0;
  const bounceDelta = (tempRunPose.hipsY - 0.925) * (0.45 + spd * 0.55) * moveBlend;

  out.hipsY = 0.925 + crouchOffset + bounceDelta + breathe * 0.008;
  out.hipsRotX = tempRunPose.hipsRotX * strideScale + (sprintBlend * 0.06);
  out.hipsRotY = tempRunPose.hipsRotY * strideScale;
  out.hipsRotZ = tempRunPose.hipsRotZ * strideScale - bank * 0.42;

  const forwardLean = p.isPressing ? 0.26 : 0.06 + spd * 0.12 + sprintBlend * 0.11;
  out.torsoRotX = forwardLean;
  out.torsoRotY = tempRunPose.torsoRotY * strideScale;
  out.torsoRotZ = tempRunPose.torsoRotZ * strideScale - bank * 0.78;
  out.torsoScaleX = 1 + breathe * 0.018;
  out.torsoScaleY = 1 + breathe * 0.01;
  out.torsoScaleZ = 1 + breathe * 0.025;

  // Head stabilization & active scanning for teammates/ball
  out.headRotX = -forwardLean * 0.55 + p.headPitch;
  out.headRotY = THREE.MathUtils.clamp(p.headYaw - out.torsoRotY * 0.55, -0.92, 0.92);
  out.headRotZ = bank * 0.42;

  // Legs driven by keyframed biomechanical gait
  out.lHipX = -0.05 * (1 - moveBlend) + tempRunPose.lHipX * strideScale;
  out.lHipY = 0;
  out.lHipZ = (p.isPressing ? 0.16 : 0.065) * (1 - moveBlend * 0.55);
  out.lKneeX = 0.10 + (tempRunPose.lKneeX - 0.10) * strideScale + (p.isPressing ? 0.26 : 0);
  out.lAnkleX = tempRunPose.lAnkleX * strideScale;

  out.rHipX = -0.05 * (1 - moveBlend) + tempRunPose.rHipX * strideScale;
  out.rHipY = 0;
  out.rHipZ = -(p.isPressing ? 0.16 : 0.065) * (1 - moveBlend * 0.55);
  out.rKneeX = 0.10 + (tempRunPose.rKneeX - 0.10) * strideScale + (p.isPressing ? 0.26 : 0);
  out.rAnkleX = tempRunPose.rAnkleX * strideScale;

  // Natural athletic arm pumping (elbow bend + shoulder swing!)
  const armSpread = (p.isPressing ? 0.42 : p.isDribbling ? 0.26 : 0.17) + Math.abs(bank) * 0.48;
  out.lShX = 0.05 * (1 - moveBlend) + tempRunPose.lShX * armScale;
  out.lShY = tempRunPose.lShY * armScale;
  out.lShZ = armSpread + (bank > 0 ? bank * 0.35 : 0);
  out.lElX = -0.26 + (tempRunPose.lElX + 0.26) * (0.55 + spd * 0.45) * moveBlend;
  out.lElZ = 0;

  out.rShX = 0.05 * (1 - moveBlend) + tempRunPose.rShX * armScale;
  out.rShY = tempRunPose.rShY * armScale;
  out.rShZ = -armSpread + (bank < 0 ? bank * 0.35 : 0);
  out.rElX = -0.26 + (tempRunPose.rElX + 0.26) * (0.55 + spd * 0.45) * moveBlend;
  out.rElZ = 0;
}

// ============================================================================
// 6. UPPER-BODY TEAMMATE POINTING & INSTRUCTION LAYER
// Layered naturally on top of walk/jog/idle so players point into space & direct teammates!
// ============================================================================
export function applyTeammateGesture(
  pose: BonePose,
  gesture: TeammateGesture,
  gestureProgress: number
): void {
  if (gesture === 'none') return;
  // Smooth ease-in -> hold -> ease-out envelope over the gesture duration!
  const env =
    gestureProgress < 0.2
      ? smoothHermite(gestureProgress / 0.2)
      : gestureProgress > 0.8
      ? smoothHermite((1 - gestureProgress) / 0.2)
      : 1;
  if (env <= 0.01) return;

  const pulse = Math.sin(gestureProgress * Math.PI * 3) * 0.09;

  if (gesture === 'point_right') {
    // Right arm extends forward/slightly out pointing clearly to a teammate or open lane!
    pose.rShX = THREE.MathUtils.lerp(pose.rShX, -1.42 + pulse, env);
    pose.rShY = THREE.MathUtils.lerp(pose.rShY, -0.22, env);
    pose.rShZ = THREE.MathUtils.lerp(pose.rShZ, -0.34, env);
    pose.rElX = THREE.MathUtils.lerp(pose.rElX, -0.14, env);
    pose.torsoRotY = THREE.MathUtils.lerp(pose.torsoRotY, 0.14, env * 0.5);
  } else if (gesture === 'point_left') {
    // Left arm extends pointing to open space / flank teammate!
    pose.lShX = THREE.MathUtils.lerp(pose.lShX, -1.42 + pulse, env);
    pose.lShY = THREE.MathUtils.lerp(pose.lShY, 0.22, env);
    pose.lShZ = THREE.MathUtils.lerp(pose.lShZ, 0.34, env);
    pose.lElX = THREE.MathUtils.lerp(pose.lElX, -0.14, env);
    pose.torsoRotY = THREE.MathUtils.lerp(pose.torsoRotY, -0.14, env * 0.5);
  } else if (gesture === 'call_ball') {
    // Striker/winger raises right hand up waving clearly to demand a pass!
    const wave = Math.sin(gestureProgress * Math.PI * 5) * 0.18;
    pose.rShX = THREE.MathUtils.lerp(pose.rShX, -2.42 + wave, env);
    pose.rShZ = THREE.MathUtils.lerp(pose.rShZ, -0.45, env);
    pose.rElX = THREE.MathUtils.lerp(pose.rElX, -0.38, env);
  } else if (gesture === 'direct_line') {
    // Defender/captain gestures with both hands pressing/organizing the defensive line!
    const push = Math.sin(gestureProgress * Math.PI * 4) * 0.16;
    pose.lShX = THREE.MathUtils.lerp(pose.lShX, -1.18 + push, env);
    pose.lShZ = THREE.MathUtils.lerp(pose.lShZ, 0.68, env);
    pose.lElX = THREE.MathUtils.lerp(pose.lElX, -0.34, env);
    pose.rShX = THREE.MathUtils.lerp(pose.rShX, -1.18 + push, env);
    pose.rShZ = THREE.MathUtils.lerp(pose.rShZ, -0.68, env);
    pose.rElX = THREE.MathUtils.lerp(pose.rElX, -0.34, env);
  }
}
