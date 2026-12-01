import * as THREE from 'three';
import { KitDesign, PlayerData } from '../data/types';
import { assetStore } from './assetLoader';
import {
  applyTeammateGesture,
  BonePose,
  CLIP_GET_UP_60,
  CLIP_GK_DIVE_60,
  CLIP_GK_PUNT_60,
  CLIP_PASS_60,
  CLIP_SHOOT_60,
  CLIP_STEAL_LUNGE_60,
  computeLocomotionPose,
  createNeutralPose,
  dampPose,
  sampleClip60,
  TeammateGesture,
} from './animationEngine';
import { makePS1Lambert } from './ps1Material';
import {
  createFaceTexture,
  createShortsTexture,
  createSleeveTexture,
  createWrapJerseyTexture,
  FaceEmotion,
} from './textures';

export type PlayerAnimState =
  | 'idle'
  | 'start_run'
  | 'jog'
  | 'sprint'
  | 'dribble'
  | 'pass'
  | 'shoot'
  | 'fake_shot'
  | 'steal_lunge'
  | 'slide_tackle'
  | 'press'
  | 'gk_idle'
  | 'gk_hold'
  | 'gk_punt'
  | 'gk_lament'
  | 'gk_dive_left'
  | 'gk_dive_right'
  | 'fk_breathe'
  | 'ragdoll_fall'
  | 'get_up'
  | 'complain'
  | 'pain_ground'
  | 'disappointed'
  | 'walk_disappointed'
  | 'talk_disappointed'
  | 'celebrate_slide'
  | 'celebrate_run'
  | 'celebrate_arms'
  | 'intro_wave'
  | 'warmup_hop'
  | 'exhausted_pant'
  | 'stumble';

export interface RagdollState {
  active: boolean;
  time: number;
  fallPitch: number;
  fallRoll: number;
  fallYaw: number;
  impactHeight: number;
  velY: number;
  braceSide: number;
}

export interface PoseUpdateInput {
  anim: PlayerAnimState;
  phase: number;
  dt: number;
  speedNorm: number;
  turnRate: number;
  headYaw: number;
  headPitch: number;
  ragdoll?: RagdollState;
  gesture?: TeammateGesture;
  gestureProgress?: number;
}

// ============================================================================
// CUSTOM UNIFIED SCULPTED LOW-POLY PS1 ANATOMICAL MESHES (Winning Eleven 2002)
// ============================================================================

// Single continuous athletic jersey torso: waist -> ribs -> chest -> sloped shoulders -> neck collar
// UV: U=0.5 is exact +Z FRONT, U=0.0/1.0 is exact -Z BACK (zero floating planes or Lego blocks!)
function buildSculptedTorsoGeometry(): THREE.BufferGeometry {
  const rings = [
    // [y, rx, rz, zOffset]
    [0.00, 0.148, 0.102, 0.00],  // waist tuck
    [0.12, 0.162, 0.112, 0.004], // lower ribs
    [0.26, 0.188, 0.124, 0.008], // mid chest / pecs
    [0.39, 0.215, 0.120, 0.004], // broad athletic upper chest / shoulders
    [0.46, 0.175, 0.102, -0.004],// trapezius slope
    [0.495, 0.072, 0.068, 0.00], // collar opening
  ];
  const segs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const [y, rx, rz, zOff] = rings[r];
    const v = 1 - r / (rings.length - 1);
    for (let s = 0; s <= segs; s++) {
      // s=0 => angle=-PI (-Z back); s=segs/2 => angle=0 (+Z front); s=segs => angle=+PI (-Z back)
      const u = s / segs;
      const theta = (u - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Slight athletic chest flatness & back contour
      const x = sinT * rx;
      const z = cosT * rz + zOff + (cosT > 0 && r === 2 ? 0.01 : 0);
      positions.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      // Outward-facing CCW winding: (+X) x (+Y) = +Z outward normal
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Single unified sculpted anatomical PS1 head with GUARANTEED +Z FRONT FACE UV!
// Group 0 = Front face triangles (mapped to Nano Banana fictional PS1 face texture dead-center on +Z!)
// Group 1 = Back/sides/top cranium triangles (mapped to clean matching skin material, zero z-fighting!)
function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  // Anatomical horizontal cross-section rings from chin (y=0.055) to crown (y=0.295)
  const rings = [
    // [y, rx, rz, zShift]
    [0.055, 0.025, 0.028, 0.022], // chin tip
    [0.088, 0.068, 0.078, 0.014], // jawline
    [0.130, 0.088, 0.098, 0.010], // mouth / lower cheeks
    [0.178, 0.096, 0.108, 0.012], // cheekbones / nose level
    [0.222, 0.098, 0.108, 0.004], // brow / forehead
    [0.266, 0.084, 0.095, -0.004],// upper cranium
    [0.295, 0.030, 0.034, -0.006],// crown cap
  ];
  const segs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const [y, rx, rz, zShift] = rings[r];
    for (let s = 0; s <= segs; s++) {
      const frac = s / segs;
      const theta = (frac - 0.5) * Math.PI * 2; // 0 = exact +Z FRONT!
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Subtle nose ridge protrusion right at front center (theta ~ 0, r === 3)
      const noseBump = r === 3 && cosT > 0.85 ? (cosT - 0.85) * 0.06 : 0;
      const x = sinT * rx;
      const z = cosT * rz + zShift + noseBump;
      positions.push(x, y, z);

      // Guaranteed +Z frontal face UV projection!
      const u = THREE.MathUtils.clamp(0.5 + theta / (Math.PI * 0.68), 0.02, 0.98);
      const v = THREE.MathUtils.clamp((y - 0.065) / 0.195, 0.02, 0.98);
      uvs.push(u, v);
    }
  }

  const faceIndices: number[] = [];
  const skinIndices: number[] = [];
  const stride = segs + 1;

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;

      // Center angle of this quad around +Z (s = segs/2 is exact front!)
      const midAngle = ((s + 0.5) / segs - 0.5) * Math.PI * 2;
      const isFrontFace = Math.abs(midAngle) < Math.PI * 0.34 && r >= 0 && r <= 4;

      if (isFrontFace) {
        faceIndices.push(a, b, c, b, d, c);
      } else {
        skinIndices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...faceIndices, ...skinIndices]);
  geo.addGroup(0, faceIndices.length, 0); // Material 0 = Front Face Texture!
  geo.addGroup(faceIndices.length, skinIndices.length, 1); // Material 1 = Matching Skin!
  geo.computeVertexNormals();
  return geo;
}

// Shared immutable base geometries (huge GPU memory & draw-call optimization!)
let sharedTorsoGeo: THREE.BufferGeometry | null = null;
let sharedHeadGeo: THREE.BufferGeometry | null = null;

function getTorsoGeo(): THREE.BufferGeometry {
  if (!sharedTorsoGeo) sharedTorsoGeo = buildSculptedTorsoGeometry();
  return sharedTorsoGeo;
}
function getHeadGeo(): THREE.BufferGeometry {
  if (!sharedHeadGeo) sharedHeadGeo = buildSculptedHeadGeometry();
  return sharedHeadGeo;
}

// Build 7 distinct sculpted 3D PS1 hairstyles textured with Nano Banana hair textures!
function buildHairMesh(hairStyle: number, hairMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // Base skull hair cap (covers crown & upper back cleanly without dipping onto brow!)
  const baseCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.106, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.50),
    hairMat
  );
  baseCap.scale.set(0.95, 1.04, 1.04);
  baseCap.position.set(0, 0.214, -0.012);
  g.add(baseCap);

  // Back of head hair shell (covers nape cleanly from behind)
  const backShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.098, 0.088, 0.12, 8, 1, false, Math.PI * 0.55, Math.PI * 0.9),
    hairMat
  );
  backShell.position.set(0, 0.165, -0.014);
  g.add(backShell);

  if (hairStyle === 1) {
    // TOPETE / POMPADOUR (sculpted raised swept front quiff!)
    const quiff = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.145), hairMat);
    quiff.position.set(0, 0.295, 0.032);
    quiff.rotation.x = -0.26;
    g.add(quiff);
    const wave = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.09, 7), hairMat);
    wave.rotation.z = Math.PI / 2;
    wave.position.set(0, 0.285, 0.072);
    g.add(wave);
  } else if (hairStyle === 2) {
    // LONG 90s FLOWING HAIR / MULLET (exact P. Nemeth / Batistuta style from bom_exemplo!)
    const crownVolume = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.075, 0.205), hairMat);
    crownVolume.position.set(0, 0.275, -0.008);
    g.add(crownVolume);

    const longBack = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.122, 0.22, 8), hairMat);
    longBack.scale.set(1.02, 1, 0.72);
    longBack.position.set(0, 0.115, -0.072);
    longBack.rotation.x = 0.18;
    g.add(longBack);

    // Side locks framing temples/ears
    const sideGeo = new THREE.BoxGeometry(0.036, 0.15, 0.085);
    const lLock = new THREE.Mesh(sideGeo, hairMat);
    lLock.position.set(0.095, 0.165, -0.01);
    const rLock = new THREE.Mesh(sideGeo, hairMat);
    rLock.position.set(-0.095, 0.165, -0.01);
    g.add(lLock, rLock);
  } else if (hairStyle === 3) {
    // MEDIUM SWEPT / PARTED 2002 STYLE
    const topSwept = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat);
    topSwept.scale.set(1.04, 0.92, 1.08);
    topSwept.position.set(0, 0.228, -0.006);
    g.add(topSwept);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.065), hairMat);
    fringe.position.set(0.01, 0.265, 0.078);
    fringe.rotation.z = -0.14;
    g.add(fringe);
  } else if (hairStyle === 4) {
    // FULL CURLY / AFRO VOLUME
    const afro = new THREE.Mesh(new THREE.DodecahedronGeometry(0.126, 1), hairMat);
    afro.scale.set(1.04, 0.92, 1.04);
    afro.position.set(0, 0.255, -0.016);
    g.add(afro);
  } else if (hairStyle === 5) {
    // BUZZ CUT (clean tight minimal hair)
    baseCap.scale.set(0.92, 1.0, 0.99);
    backShell.visible = false;
  } else if (hairStyle === 6) {
    // SPIKY TOPETE / FAUX-HAWK CREST
    const ridge1 = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.085, 5), hairMat);
    ridge1.position.set(0, 0.31, 0.055);
    ridge1.rotation.x = 0.22;
    const ridge2 = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.08, 5), hairMat);
    ridge2.position.set(0, 0.315, -0.005);
    const ridge3 = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.075, 5), hairMat);
    ridge3.position.set(0, 0.295, -0.065);
    ridge3.rotation.x = -0.3;
    g.add(ridge1, ridge2, ridge3);
  }

  return g;
}

export class PlayerRig {
  public readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftHandAnchor = new THREE.Object3D();
  private readonly rightHandAnchor = new THREE.Object3D();
  private readonly tmpHandA = new THREE.Vector3();
  private readonly tmpHandB = new THREE.Vector3();

  private readonly leftShoulder = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly rightElbow = new THREE.Group();

  private readonly leftHip = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly rightKnee = new THREE.Group();
  private readonly leftAnkle = new THREE.Group();
  private readonly rightAnkle = new THREE.Group();

  private readonly shadowMesh: THREE.Mesh;
  private readonly cursorGroup = new THREE.Group();
  private readonly cursorMat: THREE.MeshBasicMaterial;
  private readonly faceMat: THREE.MeshLambertMaterial;

  private readonly player: PlayerData;
  private currentEmotion: FaceEmotion = 'neutral';
  private readonly currentPose: BonePose = createNeutralPose();
  private readonly targetPose: BonePose = createNeutralPose();

  constructor(player: PlayerData, kit: KitDesign) {
    this.player = player;
    const scaleY = player.appearance.heightCm / 180;
    const scaleXZ = player.appearance.build;

    // Use exact auto-sampled skin tone from the face texture so face/ears/neck/arms blend seamlessly!
    const matchedSkinHex = assetStore.getMatchedSkinColor(player.appearance.faceId, player.appearance.skinColor);
    const skinMat = makePS1Lambert({ color: matchedSkinHex });
    const hairTex = assetStore.hairTextures.get(player.appearance.facialHair % 4) ?? null;
    const hairMat = makePS1Lambert({
      color: hairTex ? '#ffffff' : player.appearance.hairColor,
      map: hairTex ?? undefined,
    });
    const wrapJerseyTex = createWrapJerseyTexture(kit, player.number);
    const torsoMat = makePS1Lambert({ map: wrapJerseyTex });
    const sleeveTex = createSleeveTexture(kit);
    const sleeveMat = makePS1Lambert({ map: sleeveTex });
    const shortsTex = createShortsTexture(kit);
    const shortsMat = makePS1Lambert({ map: shortsTex });
    const socksMat = makePS1Lambert({ color: kit.socks });
    const bootMat = makePS1Lambert({ color: '#14161b' });
    const stripeMat = makePS1Lambert({ color: kit.shirtSecondary });

    // Ground directional shadow
    const shadowGeo = new THREE.CircleGeometry(0.46, 12);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#0a1208',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.scale.set(0.84, 1.48, 1);
    this.shadowMesh.position.set(0.18, 0.024, 0.08);
    this.root.add(this.shadowMesh);

    // Sleek compact WE2002 overhead triangle cursor
    this.cursorMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide });
    const triMesh = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 3), this.cursorMat);
    triMesh.rotation.x = Math.PI;
    this.cursorGroup.add(triMesh);
    this.cursorGroup.position.set(0, 2.15 * scaleY, 0);
    this.cursorGroup.visible = false;
    this.root.add(this.cursorGroup);

    this.body.scale.set(scaleXZ, scaleY, scaleXZ);
    this.root.add(this.body);

    // === HIPS / PELVIS ===
    this.hips.position.set(0, 0.93, 0);
    this.body.add(this.hips);

    const pelvisGeo = new THREE.CylinderGeometry(0.152, 0.172, 0.18, 10);
    pelvisGeo.scale(1.16, 1, 0.74);
    const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
    pelvis.castShadow = true;
    this.hips.add(pelvis);

    // === UNIFIED SCULPTED ANATOMICAL TORSO (zero floating planes!) ===
    this.torsoGroup.position.set(0, 0.07, 0);
    this.hips.add(this.torsoGroup);

    const torsoMesh = new THREE.Mesh(getTorsoGeo(), torsoMat);
    torsoMesh.castShadow = true;
    this.torsoGroup.add(torsoMesh);

    // === NECK + UNIFIED SCULPTED HEAD (+Z FRONT FACE UV) + 3D EARS + 7 HAIRSTYLES ===
    this.headGroup.position.set(0, 0.485, 0);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.085, 8), skinMat);
    neck.position.y = 0.036;
    this.headGroup.add(neck);

    this.faceMat = makePS1Lambert({
      map: createFaceTexture(player.appearance, 'neutral'),
    });
    const headMesh = new THREE.Mesh(getHeadGeo(), [this.faceMat, skinMat]);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Sculpted 3D anatomical ears (left & right sides of head!)
    const earGeo = new THREE.SphereGeometry(0.028, 6, 5);
    earGeo.scale(0.45, 1.38, 0.78);
    const leftEar = new THREE.Mesh(earGeo, skinMat);
    leftEar.position.set(0.095, 0.168, -0.008);
    leftEar.rotation.set(0.08, -0.22, -0.18);
    const rightEar = new THREE.Mesh(earGeo, skinMat);
    rightEar.position.set(-0.095, 0.168, -0.008);
    rightEar.rotation.set(0.08, 0.22, 0.18);
    this.headGroup.add(leftEar, rightEar);

    const hairGroup = buildHairMesh(player.appearance.hairStyle, hairMat);
    this.headGroup.add(hairGroup);

    // === ARTICULATED ARMS + REAL SCULPTED 3D HANDS / GOALKEEPER GLOVES ===
    const isGk = player.position === 'GK';
    const handMat = isGk ? makePS1Lambert({ color: '#f8fafc' }) : skinMat;
    const gloveStrapMat = isGk ? makePS1Lambert({ color: kit.shirtAccent }) : skinMat;

    const buildArm = (
      shoulder: THREE.Group,
      elbow: THREE.Group,
      handAnchor: THREE.Object3D,
      sideSign: number
    ) => {
      shoulder.position.set(sideSign * 0.192, 0.405, 0.002);
      this.torsoGroup.add(shoulder);

      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.066, 7, 5), sleeveMat);
      deltoid.scale.set(1.0, 0.92, 0.92);
      deltoid.position.y = 0.012;
      shoulder.add(deltoid);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.055, 0.19, 8), sleeveMat);
      sleeve.position.y = -0.078;
      sleeve.castShadow = true;
      shoulder.add(sleeve);

      const bicep = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.14, 7), skinMat);
      bicep.position.y = -0.20;
      shoulder.add(bicep);

      elbow.position.set(0, -0.265, 0);
      shoulder.add(elbow);
      elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), skinMat));

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.031, 0.23, 7), skinMat);
      forearm.position.y = -0.115;
      elbow.add(forearm);

      // Sculpted Hand Assembly (Wrist + Palm + Curved Fingers + Thumb!)
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.232, 0.005);
      elbow.add(handGroup);

      if (isGk) {
        // Padded Goalkeeper Glove with wrist strap, wide catching palm, curved fingers & thumb
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.036, 7), gloveStrapMat);
        strap.position.y = -0.01;
        handGroup.add(strap);

        const palm = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.078, 0.082), handMat);
        palm.position.set(0, -0.052, 0.008);
        handGroup.add(palm);

        const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.072, 0.076), handMat);
        fingers.position.set(-sideSign * 0.006, -0.112, 0.012);
        fingers.rotation.z = -sideSign * 0.18;
        handGroup.add(fingers);

        const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.052, 0.028), handMat);
        thumb.position.set(-sideSign * 0.012, -0.068, 0.054);
        thumb.rotation.x = 0.45;
        handGroup.add(thumb);
      } else {
        // Anatomical low-poly PS1 human hand (wrist -> palm -> curled fingers -> forward thumb!)
        const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.028, 0.026, 6), handMat);
        wrist.position.y = -0.01;
        handGroup.add(wrist);

        const palm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.068, 0.064), handMat);
        palm.position.set(0, -0.050, 0.006);
        handGroup.add(palm);

        const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.064, 0.058), handMat);
        fingers.position.set(-sideSign * 0.008, -0.104, 0.010);
        fingers.rotation.z = -sideSign * 0.24;
        handGroup.add(fingers);

        const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.046, 0.022), handMat);
        thumb.position.set(-sideSign * 0.010, -0.062, 0.042);
        thumb.rotation.x = 0.48;
        handGroup.add(thumb);
      }

      // Exact palm center anchor so held ball sits flush between BOTH gloved hands!
      handAnchor.position.set(-sideSign * 0.014, -0.072, 0.018);
      handGroup.add(handAnchor);
    };
    buildArm(this.leftShoulder, this.leftElbow, this.leftHandAnchor, 1);
    buildArm(this.rightShoulder, this.rightElbow, this.rightHandAnchor, -1);

    // === SCULPTED FLARED SHORTS + THIGHS + KNEE JOINTS + CALVES/SOCKS + BOOTS ===
    const buildLeg = (hip: THREE.Group, knee: THREE.Group, ankle: THREE.Group, sideSign: number) => {
      hip.position.set(sideSign * 0.102, -0.05, 0);
      this.hips.add(hip);

      // Flared athletic shorts leg (matching bom_exemplo!)
      const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.104, 0.25, 8), shortsMat);
      shortLeg.position.y = -0.115;
      shortLeg.castShadow = true;
      hip.add(shortLeg);

      const sStripe = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.23, 0.028), stripeMat);
      sStripe.position.set(sideSign * 0.094, -0.115, 0);
      hip.add(sStripe);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.056, 0.23, 8), skinMat);
      thigh.position.y = -0.31;
      thigh.castShadow = true;
      hip.add(thigh);

      knee.position.set(0, -0.425, 0);
      hip.add(knee);
      knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 5), skinMat));

      // Sock turnover cuff + muscular calf
      const upperShin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.06, 0.14, 8), socksMat);
      upperShin.position.y = -0.09;
      upperShin.castShadow = true;
      knee.add(upperShin);

      const lowerShin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.039, 0.26, 8), socksMat);
      lowerShin.position.y = -0.27;
      lowerShin.castShadow = true;
      knee.add(lowerShin);

      ankle.position.set(0, -0.41, 0);
      knee.add(ankle);

      const heel = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), bootMat);
      heel.position.set(0, -0.02, -0.01);
      ankle.add(heel);

      const toeBox = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.044, 0.19, 6), bootMat);
      toeBox.rotation.x = Math.PI / 2;
      toeBox.scale.set(1.15, 1, 0.72);
      toeBox.position.set(0, -0.03, 0.075);
      ankle.add(toeBox);
    };
    buildLeg(this.leftHip, this.leftKnee, this.leftAnkle, 1);
    buildLeg(this.rightHip, this.rightKnee, this.rightAnkle, -1);
  }

  public getGkHandBallWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.leftHandAnchor.getWorldPosition(this.tmpHandA);
    this.rightHandAnchor.getWorldPosition(this.tmpHandB);
    out.copy(this.tmpHandA).add(this.tmpHandB).multiplyScalar(0.5);
    return out;
  }

  public getTorsoWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.torsoGroup.getWorldPosition(out);
    out.y += 0.22;
    return out;
  }

  public setIndicator(visible: boolean, colorHex = '#38bdf8'): void {
    this.cursorGroup.visible = visible;
    if (visible) this.cursorMat.color.set(colorHex);
  }

  public setEmotion(emotion: FaceEmotion): void {
    if (this.currentEmotion === emotion) return;
    this.currentEmotion = emotion;
    this.faceMat.map = createFaceTexture(this.player.appearance, emotion);
    this.faceMat.needsUpdate = true;
  }

  public updatePose(inp: PoseUpdateInput): void {
    const { anim, phase, dt, speedNorm, turnRate, headYaw, headPitch, ragdoll, gesture, gestureProgress } = inp;
    const tPose = this.targetPose;

    if (this.cursorGroup.visible) {
      this.cursorGroup.rotation.y = phase * 0.5;
    }

    if (anim === 'complain') this.setEmotion('complain');
    else if (anim === 'pain_ground' || anim === 'ragdoll_fall') this.setEmotion('pain');
    else if (anim === 'disappointed' || anim === 'walk_disappointed' || anim === 'talk_disappointed' || anim === 'gk_lament') this.setEmotion('disappointed');
    else if (anim === 'celebrate_arms' || anim === 'celebrate_run' || anim === 'celebrate_slide') this.setEmotion('celebrate');
    else this.setEmotion('neutral');

    let blendSpeed = 13;

    if (anim === 'idle' || anim === 'jog' || anim === 'sprint' || anim === 'dribble' || anim === 'press') {
      computeLocomotionPose(tPose, {
        speedNorm: anim === 'idle' ? 0 : speedNorm,
        turnRate,
        isSprinting: anim === 'sprint',
        isDribbling: anim === 'dribble',
        isPressing: anim === 'press',
        phase,
        headYaw,
        headPitch,
      });
      // Natural teammate pointing & calling-for-ball gestures layered cleanly on upper body!
      if (gesture && gesture !== 'none' && anim !== 'sprint' && anim !== 'press') {
        applyTeammateGesture(tPose, gesture, gestureProgress ?? 0.5);
      }
      blendSpeed = 13;
    } else if (anim === 'celebrate_run') {
      // Natural ground-synchronized running stride (NO hyper-speed cartoon legs!) with celebratory raised arms!
      computeLocomotionPose(tPose, {
        speedNorm: Math.max(0.45, speedNorm),
        turnRate,
        isSprinting: false,
        isDribbling: false,
        isPressing: false,
        phase,
        headYaw,
        headPitch: -0.1,
      });
      const armWave = Math.sin(phase * 0.55) * 0.14;
      tPose.torsoRotX = -0.05;
      tPose.lShX = -2.22 + armWave; tPose.lShZ = 0.68; tPose.lElX = -0.34;
      tPose.rShX = -2.22 - armWave; tPose.rShZ = -0.68; tPose.rElX = -0.34;
      blendSpeed = 11;
    } else if (anim === 'start_run') {
      // Explosive forward launch drive when accelerating from standstill!
      computeLocomotionPose(tPose, {
        speedNorm: Math.max(0.75, speedNorm),
        turnRate,
        isSprinting: true,
        isDribbling: false,
        isPressing: false,
        phase,
        headYaw,
        headPitch,
      });
      tPose.hipsY -= 0.07;
      tPose.torsoRotX += 0.22;
      tPose.lElX = -1.38;
      tPose.rElX = -1.38;
      blendSpeed = 15;
    } else if (anim === 'gk_hold') {
      // Goalkeeper holding the ball securely gripped between BOTH gloved palms at chest/midriff!
      computeLocomotionPose(tPose, {
        speedNorm,
        turnRate,
        isSprinting: false,
        isDribbling: false,
        isPressing: false,
        phase,
        headYaw,
        headPitch,
      });
      tPose.torsoRotX = 0.08;
      // Elbows tucked slightly out, forearms angled cleanly inward so both gloves press the sides of the 25cm ball!
      tPose.lShX = -0.62; tPose.lShY = -0.16; tPose.lShZ = 0.28; tPose.lElX = -1.24; tPose.lElZ = -0.34;
      tPose.rShX = -0.62; tPose.rShY = 0.16; tPose.rShZ = -0.28; tPose.rElX = -1.24; tPose.rElZ = 0.34;
      blendSpeed = 16;
    } else if (anim === 'walk_disappointed' || anim === 'talk_disappointed') {
      // Conceding team walks slowly back toward kickoff positions shaking heads, hands on hips, or talking!
      computeLocomotionPose(tPose, {
        speedNorm: Math.max(0.22, speedNorm),
        turnRate,
        isSprinting: false,
        isDribbling: false,
        isPressing: false,
        phase,
        headYaw: anim === 'talk_disappointed' ? Math.sin(phase * 0.9) * 0.42 : Math.sin(phase * 1.1) * 0.24,
        headPitch: 0.22,
      });
      tPose.torsoRotX = 0.18;
      if (anim === 'talk_disappointed') {
        const gWave = Math.sin(phase * 1.4);
        tPose.rShX = -0.65 + gWave * 0.22;
        tPose.rShZ = -0.48;
        tPose.rElX = -0.8;
        tPose.lShX = -0.15; tPose.lShZ = 0.42; tPose.lElX = -0.35; tPose.lElZ = -0.7;
      } else {
        tPose.lShX = -0.15; tPose.lShZ = 0.45; tPose.lElX = -0.3; tPose.lElZ = -0.82;
        tPose.rShX = -0.15; tPose.rShZ = -0.45; tPose.rElX = -0.3; tPose.rElZ = 0.82;
      }
      blendSpeed = 9;
    } else {
      Object.assign(tPose, createNeutralPose());
      tPose.headRotY = THREE.MathUtils.clamp(headYaw, -0.85, 0.85);
      tPose.headRotX = headPitch;

      switch (anim) {
        case 'steal_lunge': {
          sampleClip60(tPose, CLIP_STEAL_LUNGE_60, phase);
          blendSpeed = 20;
          break;
        }
        case 'get_up': {
          sampleClip60(tPose, CLIP_GET_UP_60, phase);
          blendSpeed = 14;
          break;
        }
        case 'gk_dive_left':
        case 'gk_dive_right': {
          // True 60FPS keyframed dive with Beginning (crouch coil) -> Middle (airborne stretch) -> End (turf slide & roll)!
          sampleClip60(tPose, CLIP_GK_DIVE_60, phase, anim === 'gk_dive_right');
          blendSpeed = 24;
          break;
        }
        case 'gk_punt': {
          // True 60FPS keyframed goalkeeper drop-kick: step -> extend & release ball -> wind-up -> volley kick -> follow-through!
          sampleClip60(tPose, CLIP_GK_PUNT_60, phase);
          blendSpeed = 22;
          break;
        }
        case 'pass': {
          sampleClip60(tPose, CLIP_PASS_60, phase);
          blendSpeed = 22;
          break;
        }
        case 'shoot': {
          sampleClip60(tPose, CLIP_SHOOT_60, phase);
          blendSpeed = 24;
          break;
        }
        case 'fk_breathe': {
          const pulse = Math.sin(phase * 2.8);
          const deep = 0.5 + 0.5 * pulse;
          tPose.hipsY = 0.93 + deep * 0.014;
          tPose.torsoScaleX = 1 + deep * 0.055;
          tPose.torsoScaleY = 1 + deep * 0.025;
          tPose.torsoScaleZ = 1 + deep * 0.075;
          tPose.torsoRotX = 0.06 - deep * 0.04;
          tPose.headRotX = 0.04 + pulse * 0.03;
          tPose.lHipZ = 0.14; tPose.rHipZ = -0.14;
          tPose.lShX = -0.18; tPose.lShZ = 0.52 + deep * 0.07; tPose.lElX = -0.25; tPose.lElZ = -0.95;
          tPose.rShX = -0.18; tPose.rShZ = -0.52 - deep * 0.07; tPose.rElX = -0.25; tPose.rElZ = 0.95;
          blendSpeed = 10;
          break;
        }
        case 'gk_idle': {
          const bounce = Math.sin(phase * 3.2);
          tPose.hipsY = 0.82 + bounce * 0.016;
          tPose.torsoRotX = 0.24;
          tPose.headRotX = -0.18;
          tPose.lHipX = -0.34; tPose.lHipZ = 0.22; tPose.lKneeX = 0.62; tPose.lAnkleX = -0.24;
          tPose.rHipX = -0.34; tPose.rHipZ = -0.22; tPose.rKneeX = 0.62; tPose.rAnkleX = -0.24;
          tPose.lShX = -0.55; tPose.lShZ = 0.42; tPose.lElX = -0.78;
          tPose.rShX = -0.55; tPose.rShZ = -0.42; tPose.rElX = -0.78;
          break;
        }
        case 'gk_lament': {
          // Conceding Goalkeeper stands in place, plants BOTH hands on his waist/hips, bows head & shakes slowly!
          const sigh = 0.5 + 0.5 * Math.sin(phase * 1.9);
          tPose.hipsY = 0.92 - sigh * 0.008;
          tPose.torsoRotX = 0.14 + sigh * 0.03;
          tPose.torsoScaleX = 1 + sigh * 0.03;
          tPose.torsoScaleZ = 1 + sigh * 0.04;
          tPose.headRotX = 0.44;
          tPose.headRotY = Math.sin(phase * 1.35) * 0.18;
          tPose.lHipZ = 0.12; tPose.rHipZ = -0.12;
          tPose.lShX = -0.16; tPose.lShZ = 0.58; tPose.lElX = -0.22; tPose.lElZ = -1.04;
          tPose.rShX = -0.16; tPose.rShZ = -0.58; tPose.rElX = -0.22; tPose.rElZ = 1.04;
          blendSpeed = 8;
          break;
        }
        case 'fake_shot': {
          const w = Math.sin(Math.min(1, phase) * Math.PI);
          tPose.hipsY = 0.81;
          tPose.hipsRotY = w * 0.72;
          tPose.torsoRotX = 0.24; tPose.torsoRotY = -w * 0.38; tPose.torsoRotZ = -w * 0.34;
          tPose.lHipX = -0.46 * w; tPose.lHipZ = 0.28; tPose.lKneeX = 0.88 * w;
          tPose.rHipX = 0.42 * w; tPose.rHipZ = -0.2; tPose.rKneeX = 0.72 * w;
          tPose.lShX = -0.35; tPose.lShZ = 0.88;
          tPose.rShX = -0.35; tPose.rShZ = -0.88;
          blendSpeed = 18;
          break;
        }
        case 'stumble': {
          const w = Math.sin(phase * 5.2);
          tPose.hipsY = 0.86;
          tPose.torsoRotX = -0.18; tPose.torsoRotY = w * 0.30; tPose.torsoRotZ = w * 0.26;
          tPose.lShX = -0.42; tPose.lShZ = 0.78;
          tPose.rShX = -0.42; tPose.rShZ = -0.78;
          tPose.lHipX = -0.26; tPose.lKneeX = 0.5;
          tPose.rHipX = 0.3; tPose.rKneeX = 0.45;
          blendSpeed = 14;
          break;
        }
        case 'slide_tackle': {
          tPose.hipsY = 0.24;
          tPose.hipsRotX = -1.32; tPose.hipsRotY = 0.18; tPose.hipsRotZ = 0.32;
          tPose.torsoRotX = 0.35;
          tPose.rHipX = -0.22; tPose.rKneeX = 0.12;
          tPose.lHipX = -0.55; tPose.lHipZ = 0.35; tPose.lKneeX = 1.45;
          tPose.lShX = 0.35; tPose.lShZ = 0.85; tPose.lElX = -0.4;
          tPose.rShX = -0.55; tPose.rShZ = -0.65;
          blendSpeed = 16;
          break;
        }
        case 'ragdoll_fall': {
          const rd = ragdoll;
          const t = rd ? rd.time : phase;
          const fallP = Math.min(1, t / 0.55);
          const bracePeak = Math.sin(Math.min(1, t / 0.65) * Math.PI);
          const bSide = rd ? rd.braceSide : 1;
          tPose.hipsY = Math.max(0.18, rd ? rd.impactHeight : 0.9 - fallP * 0.72);
          tPose.hipsRotX = rd ? rd.fallPitch : -fallP * 1.48;
          tPose.hipsRotY = rd ? rd.fallYaw : 0;
          const rollExtra = t > 0.45 ? Math.sin((t - 0.45) * 4.2) * 0.92 * bSide : 0;
          tPose.hipsRotZ = (rd ? rd.fallRoll : bSide * fallP * 0.45) + rollExtra;
          tPose.torsoRotX = 0.25 + bracePeak * 0.28;
          tPose.headRotX = 0.42;
          if (fallP < 0.82) {
            tPose.lShX = -1.35 * bracePeak - 0.3; tPose.lShZ = 0.72 + bSide * 0.25; tPose.lElX = -0.35 - fallP * 0.65;
            tPose.rShX = -1.35 * bracePeak - 0.3; tPose.rShZ = -0.72 + bSide * 0.25; tPose.rElX = -0.35 - fallP * 0.65;
          } else {
            tPose.lShX = -0.95; tPose.lShZ = -0.25; tPose.lElX = -0.85;
            tPose.rShX = -0.95; tPose.rShZ = 0.25; tPose.rElX = -0.85;
          }
          tPose.lHipX = -0.55 - bracePeak * 0.45; tPose.lKneeX = 0.85 + fallP * 0.65;
          tPose.rHipX = -0.25 - fallP * 0.85; tPose.rKneeX = 0.45 + fallP * 1.05;
          blendSpeed = 16;
          break;
        }
        case 'complain': {
          const wave = Math.sin(phase * 3.8);
          tPose.hipsY = 0.92;
          tPose.torsoRotX = 0.12; tPose.torsoRotY = wave * 0.14;
          tPose.headRotY = wave * 0.32;
          tPose.lShX = -1.12 + wave * 0.26; tPose.lShZ = 0.88; tPose.lElX = -0.58;
          tPose.rShX = -1.12 - wave * 0.26; tPose.rShZ = -0.88; tPose.rElX = -0.58;
          break;
        }
        case 'pain_ground': {
          const rock = Math.sin(phase * 3.2);
          tPose.hipsY = 0.18;
          tPose.hipsRotX = -1.5; tPose.hipsRotZ = rock * 0.42;
          tPose.torsoRotX = 0.32; tPose.headRotX = 0.45;
          tPose.rHipX = -1.25; tPose.rKneeX = 1.55;
          tPose.lHipX = -0.35; tPose.lKneeX = 0.6;
          tPose.lShX = -1.05; tPose.lShZ = -0.25; tPose.lElX = -0.8;
          tPose.rShX = -1.05; tPose.rShZ = 0.25; tPose.rElX = -0.8;
          break;
        }
        case 'disappointed': {
          tPose.hipsY = 0.56;
          tPose.torsoRotX = 0.34; tPose.headRotX = 0.38;
          tPose.lHipX = -0.75; tPose.lHipZ = 0.15; tPose.lKneeX = 1.52;
          tPose.rHipX = -0.75; tPose.rHipZ = -0.15; tPose.rKneeX = 1.52;
          tPose.lShX = -2.45; tPose.lShZ = 0.42; tPose.lElX = -1.45;
          tPose.rShX = -2.45; tPose.rShZ = -0.42; tPose.rElX = -1.45;
          blendSpeed = 9;
          break;
        }
        case 'celebrate_slide': {
          tPose.hipsY = 0.50;
          tPose.torsoRotX = -0.24;
          tPose.lHipX = -0.22; tPose.lKneeX = 1.72;
          tPose.rHipX = -0.22; tPose.rKneeX = 1.72;
          tPose.lShX = -0.6; tPose.lShZ = 1.15; tPose.lElX = -0.4;
          tPose.rShX = -0.6; tPose.rShZ = -1.15; tPose.rElX = -0.4;
          blendSpeed = 12;
          break;
        }
        case 'celebrate_arms': {
          // Natural human-tempo fist-pump & small celebratory hop (NO hyper-speed cartoon legs!)
          const pulse = Math.sin(phase * 1.45);
          const hop = Math.max(0, pulse) * 0.14;
          tPose.hipsY = 0.93 + hop;
          tPose.torsoRotX = -0.08;
          tPose.lShX = -2.30 + pulse * 0.22; tPose.lShZ = 0.62; tPose.lElX = -0.35;
          tPose.rShX = -2.30 - pulse * 0.22; tPose.rShZ = -0.62; tPose.rElX = -0.35;
          tPose.lHipX = -0.08 - hop * 0.5; tPose.lHipZ = 0.10; tPose.lKneeX = 0.18 + hop * 0.9;
          tPose.rHipX = -0.08 - hop * 0.5; tPose.rHipZ = -0.10; tPose.rKneeX = 0.18 + hop * 0.9;
          blendSpeed = 10;
          break;
        }
        case 'intro_wave': {
          // Natural pre-match crowd greeting: one hand raised waving gently, head scanning the stands!
          const wave = Math.sin(phase * 3.8);
          const headLook = Math.sin(phase * 1.15) * 0.42;
          tPose.hipsY = 0.93 + Math.sin(phase * 1.8) * 0.008;
          tPose.torsoRotX = 0.03;
          tPose.torsoRotY = headLook * 0.25;
          tPose.headRotY = headLook;
          tPose.headRotX = -0.08;
          tPose.rShX = -2.18; tPose.rShZ = -0.52 + wave * 0.22; tPose.rElX = -0.62 + wave * 0.15;
          tPose.lShX = 0.08; tPose.lShZ = 0.18; tPose.lElX = -0.28;
          blendSpeed = 9;
          break;
        }
        case 'warmup_hop': {
          // Rhythmic athletic pre-match warm-up bounces on the balls of the feet, shaking arms loose!
          const b = Math.abs(Math.sin(phase * 3.4));
          const crouch = 1 - b;
          const headScan = Math.sin(phase * 1.3) * 0.35;
          tPose.hipsY = 0.87 + b * 0.16;
          tPose.torsoRotX = 0.09 + crouch * 0.05;
          tPose.headRotY = headScan;
          tPose.lHipX = -0.12 - crouch * 0.18; tPose.lHipZ = 0.10; tPose.lKneeX = 0.14 + crouch * 0.42; tPose.lAnkleX = b * 0.24;
          tPose.rHipX = -0.12 - crouch * 0.18; tPose.rHipZ = -0.10; tPose.rKneeX = 0.14 + crouch * 0.42; tPose.rAnkleX = b * 0.24;
          tPose.lShX = 0.12 - b * 0.18; tPose.lShZ = 0.26 + b * 0.08; tPose.lElX = -0.65 - b * 0.18;
          tPose.rShX = 0.12 - b * 0.18; tPose.rShZ = -0.26 - b * 0.08; tPose.rElX = -0.65 - b * 0.18;
          blendSpeed = 14;
          break;
        }
        case 'exhausted_pant': {
          // Exhausted footballer bent forward panting heavily with BOTH HANDS PLANTED ON KNEES!
          const pant = 0.5 + 0.5 * Math.sin(phase * 3.9);
          tPose.hipsY = 0.82 - pant * 0.014;
          tPose.torsoRotX = 0.62 + pant * 0.06;
          tPose.torsoScaleX = 1 + pant * 0.065;
          tPose.torsoScaleY = 1 + pant * 0.025;
          tPose.torsoScaleZ = 1 + pant * 0.085;
          tPose.headRotX = 0.28 - pant * 0.09;
          tPose.headRotY = THREE.MathUtils.clamp(headYaw * 0.5, -0.4, 0.4);
          // Knees bent forward slightly, wide tired stance
          tPose.lHipX = -0.38; tPose.lHipZ = 0.15; tPose.lKneeX = 0.62; tPose.lAnkleX = -0.22;
          tPose.rHipX = -0.38; tPose.rHipZ = -0.15; tPose.rKneeX = 0.62; tPose.rAnkleX = -0.22;
          // Arms angled straight down onto kneecaps!
          tPose.lShX = -0.78; tPose.lShZ = 0.12; tPose.lElX = -0.22;
          tPose.rShX = -0.78; tPose.rShZ = -0.12; tPose.rElX = -0.22;
          blendSpeed = 7.5;
          break;
        }
      }
    }

    // Smooth continuous bone interpolation (no robotic state pops!)
    dampPose(this.currentPose, tPose, blendSpeed, dt);
    const p = this.currentPose;

    this.hips.position.set(0, p.hipsY, 0);
    this.hips.rotation.set(p.hipsRotX, p.hipsRotY, p.hipsRotZ);

    this.torsoGroup.rotation.set(p.torsoRotX, p.torsoRotY, p.torsoRotZ);
    this.torsoGroup.scale.set(p.torsoScaleX, p.torsoScaleY, p.torsoScaleZ);

    this.headGroup.rotation.set(p.headRotX, p.headRotY, p.headRotZ);

    this.leftShoulder.rotation.set(p.lShX, p.lShY, p.lShZ);
    this.rightShoulder.rotation.set(p.rShX, p.rShY, p.rShZ);
    this.leftElbow.rotation.set(p.lElX, 0, p.lElZ);
    this.rightElbow.rotation.set(p.rElX, 0, p.rElZ);

    this.leftHip.rotation.set(p.lHipX, p.lHipY, p.lHipZ);
    this.rightHip.rotation.set(p.rHipX, p.rHipY, p.rHipZ);
    this.leftKnee.rotation.set(p.lKneeX, 0, 0);
    this.rightKnee.rotation.set(p.rKneeX, 0, 0);
    this.leftAnkle.rotation.set(p.lAnkleX, 0, 0);
    this.rightAnkle.rotation.set(p.rAnkleX, 0, 0);
  }
}

export class RefereeRig {
  public readonly root = new THREE.Group();
  private readonly inner: PlayerRig;
  private readonly cardMesh: THREE.Mesh;
  private readonly cardMat: THREE.MeshBasicMaterial;

  constructor() {
    const refData: PlayerData = {
      id: 'referee',
      name: 'Arbitro',
      shortName: 'REF',
      number: 0,
      position: 'CM',
      nationality: 'EN',
      overall: 80,
      age: 38,
      footedness: 'R',
      attributes: {
        attack: 50, defense: 50, stamina: 95, topSpeed: 80, acceleration: 80,
        dribble: 50, shortPass: 50, longPass: 50, shotPower: 50, shotAccuracy: 50,
        freeKick: 50, curve: 50, heading: 50, goalkeeping: 50,
      },
      appearance: {
        faceId: 6,
        skinColor: '#d9ae9c',
        hairColor: '#52443a',
        hairStyle: 0,
        facialHair: 1,
        eyeColor: '#111827',
        browStyle: 0,
        heightCm: 181,
        build: 0.98,
      },
    };
    const refKit: KitDesign = {
      shirtPrimary: '#14161b',
      shirtSecondary: '#eab308',
      shirtAccent: '#eab308',
      shorts: '#14161b',
      socks: '#14161b',
      pattern: 'sleeves',
      numberColor: '#14161b',
    };
    this.inner = new PlayerRig(refData, refKit);
    this.root.add(this.inner.root);

    this.cardMat = new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide });
    this.cardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.015), this.cardMat);
    this.cardMesh.position.set(-0.26, 2.04, 0.14);
    this.cardMesh.visible = false;
    this.root.add(this.cardMesh);
  }

  public update(anim: 'idle' | 'jog' | 'card_yellow' | 'card_red', phase: number, dt = 0.033): void {
    if (anim === 'card_yellow' || anim === 'card_red') {
      this.cardMat.color.set(anim === 'card_yellow' ? '#facc15' : '#dc2626');
      this.cardMesh.visible = true;
      this.inner.updatePose({ anim: 'celebrate_arms', phase: 0.25, dt, speedNorm: 0, turnRate: 0, headYaw: 0, headPitch: 0 });
    } else {
      this.cardMesh.visible = false;
      this.inner.updatePose({
        anim: anim === 'jog' ? 'jog' : 'idle',
        phase,
        dt,
        speedNorm: anim === 'jog' ? 0.65 : 0,
        turnRate: 0,
        headYaw: 0,
        headPitch: 0,
      });
    }
  }
}
