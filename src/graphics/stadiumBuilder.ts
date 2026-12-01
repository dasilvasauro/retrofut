import * as THREE from 'three';
import { StadiumData, TeamData, WeatherType } from '../data/types';
import { makePS1Lambert } from './ps1Material';
import {
  createAdBoardTexture,
  createCrowdTexture,
  createFlagTexture,
  createNetTexture,
  createPitchTexture,
  createSupporterBannerTexture,
} from './textures';

interface DeformableNetPanel {
  mesh: THREE.Mesh;
  geo: THREE.PlaneGeometry;
  restPos: Float32Array;
  vel: Float32Array;
  pinned: Uint8Array;
  activeEnergy: number;
}

interface WavingFlag {
  mesh: THREE.Mesh;
  geo: THREE.PlaneGeometry;
  restPos: Float32Array;
  phaseOffset: number;
  speed: number;
}

interface CrowdFlash {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  timer: number;
  duration: number;
  cooldown: number;
}

interface CrowdSmokePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  origin: THREE.Vector3;
  age: number;
  life: number;
  riseSpeed: number;
  driftX: number;
  driftZ: number;
  baseScale: number;
}

function createFlashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,252,235,0.92)');
  grad.addColorStop(0.65, 'rgba(215,235,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  // Crisp camera flash cross flare
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(15, 2, 2, 28);
  ctx.fillRect(2, 15, 28, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmokeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const blobs: [number, number, number, number][] = [
    [32, 32, 26, 0.72],
    [22, 28, 17, 0.55],
    [42, 30, 18, 0.55],
    [30, 22, 16, 0.48],
    [34, 42, 17, 0.48],
  ];
  for (const [bx, by, br, a] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.55, `rgba(245,245,245,${(a * 0.45).toFixed(2)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface BuiltStadium {
  group: THREE.Group;
  homeCrowdMat: THREE.MeshLambertMaterial;
  awayCrowdMat: THREE.MeshLambertMaterial;
  homeCrowdTexA: THREE.CanvasTexture;
  homeCrowdTexB: THREE.CanvasTexture;
  awayCrowdTexA: THREE.CanvasTexture;
  awayCrowdTexB: THREE.CanvasTexture;
  floodlightBulbs: THREE.MeshBasicMaterial[];
  cornerFlags: THREE.Mesh[];
  applyNetImpact: (worldPoint: THREE.Vector3, worldVelocity: THREE.Vector3) => void;
  updateDynamicElements: (dt: number, timeSec: number, hypeLevel?: number) => void;
  dispose: () => void;
}

export function buildStadium(
  stadium: StadiumData,
  weather: WeatherType,
  homeTeam: TeamData,
  awayTeam: TeamData
): BuiltStadium {
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  const netPanels: DeformableNetPanel[] = [];
  const wavingFlags: WavingFlag[] = [];
  const crowdFlashes: CrowdFlash[] = [];
  const crowdSmokes: CrowdSmokePuff[] = [];
  const flashTex = createFlashTexture();
  const smokeTex = createSmokeTexture();
  disposables.push(flashTex, smokeTex);

  // 1. Outer surround / track apron
  const apronColor = stadium.hasTrack ? '#7c4338' : '#2a4523';
  const apronMat = new THREE.MeshLambertMaterial({ color: apronColor });
  const apronGeo = new THREE.PlaneGeometry(185, 145);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.05;
  apron.receiveShadow = true;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  if (stadium.hasTrack) {
    const innerGeo = new THREE.PlaneGeometry(118, 82);
    const innerMat = new THREE.MeshLambertMaterial({ color: '#335429' });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = -0.025;
    group.add(inner);
    disposables.push(innerGeo, innerMat);
  }

  // 2. Real FIFA Pitch Plane (113m x 76m -> 105m x 68m playable area inside 4m margin)
  const pitchTex = createPitchTexture(stadium.turfPattern, stadium.grassTint, weather);
  const pitchGeo = new THREE.PlaneGeometry(113, 76);
  const pitchMat = new THREE.MeshLambertMaterial({ map: pitchTex });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0;
  pitch.receiveShadow = true;
  group.add(pitch);
  disposables.push(pitchTex, pitchGeo, pitchMat);

  // 3. Goals with DEFORMABLE SPRING-MASS NET PHYSICS!
  const postMat = new THREE.MeshLambertMaterial({ color: '#eef2f5' });
  const netTex = createNetTexture();
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(postMat, netTex, netMat);

  const registerNetPanel = (geo: THREE.PlaneGeometry, pos: [number, number, number], rot: [number, number, number]) => {
    const mesh = new THREE.Mesh(geo, netMat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const count = posAttr.count;
    const restPos = new Float32Array(posAttr.array.length);
    restPos.set(posAttr.array as Float32Array);
    const vel = new Float32Array(posAttr.array.length);
    const pinned = new Uint8Array(count);

    // Pin perimeter vertices to goal frame & ground so only interior mesh billows!
    const wHalf = geo.parameters.width / 2 - 0.05;
    const hHalf = geo.parameters.height / 2 - 0.05;
    for (let i = 0; i < count; i++) {
      const vx = restPos[i * 3];
      const vy = restPos[i * 3 + 1];
      if (Math.abs(vx) >= wHalf || Math.abs(vy) >= hHalf) {
        pinned[i] = 1;
      }
    }

    disposables.push(geo);
    netPanels.push({ mesh, geo, restPos, vel, pinned, activeEnergy: 0 });
    return mesh;
  };

  const buildGoal = (side: -1 | 1) => {
    const gx = side * 52.5;
    const goalW = 7.32;
    const goalH = 2.44;
    const goalD = 2.25;
    const postR = 0.065;
    const gGroup = new THREE.Group();

    const postGeo = new THREE.CylinderGeometry(postR, postR, goalH, 8);
    const barGeo = new THREE.CylinderGeometry(postR, postR, goalW + postR * 2, 8);
    const stanchionGeo = new THREE.CylinderGeometry(0.04, 0.04, goalD, 6);
    disposables.push(postGeo, barGeo, stanchionGeo);

    const lp = new THREE.Mesh(postGeo, postMat);
    lp.position.set(gx, goalH / 2, -goalW / 2);
    const rp = new THREE.Mesh(postGeo, postMat);
    rp.position.set(gx, goalH / 2, goalW / 2);

    const bar = new THREE.Mesh(barGeo, postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, goalH, 0);

    const topL = new THREE.Mesh(stanchionGeo, postMat);
    topL.rotation.z = Math.PI / 2;
    topL.position.set(gx + side * (goalD / 2), goalH, -goalW / 2);
    const topR = new THREE.Mesh(stanchionGeo, postMat);
    topR.rotation.z = Math.PI / 2;
    topR.position.set(gx + side * (goalD / 2), goalH, goalW / 2);
    const backL = new THREE.Mesh(postGeo, postMat);
    backL.position.set(gx + side * goalD, goalH / 2, -goalW / 2);
    const backR = new THREE.Mesh(postGeo, postMat);
    backR.position.set(gx + side * goalD, goalH / 2, goalW / 2);

    // Subdivided deformable nets!
    const backNet = registerNetPanel(
      new THREE.PlaneGeometry(goalW, goalH, 10, 6),
      [gx + side * goalD, goalH / 2, 0],
      [0, Math.PI / 2, 0]
    );
    const topNet = registerNetPanel(
      new THREE.PlaneGeometry(goalD, goalW, 5, 10),
      [gx + side * (goalD / 2), goalH, 0],
      [Math.PI / 2, 0, 0]
    );
    const sideNetL = registerNetPanel(
      new THREE.PlaneGeometry(goalD, goalH, 5, 6),
      [gx + side * (goalD / 2), goalH / 2, -goalW / 2],
      [0, 0, 0]
    );
    const sideNetR = registerNetPanel(
      new THREE.PlaneGeometry(goalD, goalH, 5, 6),
      [gx + side * (goalD / 2), goalH / 2, goalW / 2],
      [0, 0, 0]
    );

    gGroup.add(lp, rp, bar, topL, topR, backL, backR, backNet, topNet, sideNetL, sideNetR);
    group.add(gGroup);
  };
  buildGoal(-1);
  buildGoal(1);

  // 4. Corner Flags
  const cornerFlags: THREE.Mesh[] = [];
  const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6);
  const flagGeo = new THREE.PlaneGeometry(0.38, 0.24);
  const poleMat = new THREE.MeshLambertMaterial({ color: '#f1f5f9' });
  const flagMat = new THREE.MeshBasicMaterial({ color: '#eab308', side: THREE.DoubleSide });
  disposables.push(poleGeo, flagGeo, poleMat, flagMat);

  for (const [cx, cz] of [[-52.5, -34], [52.5, -34], [-52.5, 34], [52.5, 34]]) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(cx, 0.72, cz);
    group.add(pole);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(cx + 0.19, 1.32, cz);
    group.add(flag);
    cornerFlags.push(flag);
  }

  // 5. Perimeter Ad-Boards (Winning Eleven continuous stadium perimeter)
  const adTex = createAdBoardTexture(stadium);
  const adMat = new THREE.MeshLambertMaterial({ map: adTex });
  disposables.push(adTex, adMat);
  const adDistX = 56.8;
  const adDistZ = 37.8;

  const adNorth = new THREE.Mesh(new THREE.BoxGeometry(112, 1.0, 0.28), adMat);
  adNorth.position.set(0, 0.5, -adDistZ);
  const adSouth = new THREE.Mesh(new THREE.BoxGeometry(112, 1.0, 0.28), adMat);
  adSouth.position.set(0, 0.5, adDistZ);
  const adWest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.0, 74), adMat);
  adWest.position.set(-adDistX, 0.5, 0);
  const adEast = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.0, 74), adMat);
  adEast.position.set(adDistX, 0.5, 0);
  group.add(adNorth, adSouth, adWest, adEast);

  // 6. Stands with CLUB-COLORED Photographic Crowd (Home side wears Home colors, Away side wears Away colors!)
  const homeCrowdTexA = createCrowdTexture(stadium, homeTeam.flagColors, homeTeam.flagColors, 0);
  const homeCrowdTexB = createCrowdTexture(stadium, homeTeam.flagColors, homeTeam.flagColors, 1);
  const awayCrowdTexA = createCrowdTexture(stadium, awayTeam.flagColors, awayTeam.flagColors, 0);
  const awayCrowdTexB = createCrowdTexture(stadium, awayTeam.flagColors, awayTeam.flagColors, 1);
  const homeCrowdMat = makePS1Lambert({ map: homeCrowdTexA });
  const awayCrowdMat = makePS1Lambert({ map: awayCrowdTexA });
  const concreteMat = makePS1Lambert({ color: '#4b5058' });
  const darkTunnelMat = makePS1Lambert({ color: '#111317' });
  const roofMat = makePS1Lambert({ color: '#323741', side: THREE.DoubleSide });

  const homeFlagTex = createFlagTexture(homeTeam.flagColors, homeTeam.flagPattern);
  const awayFlagTex = createFlagTexture(awayTeam.flagColors, awayTeam.flagPattern);
  const homeFlagMat = makePS1Lambert({ map: homeFlagTex, side: THREE.DoubleSide });
  const awayFlagMat = makePS1Lambert({ map: awayFlagTex, side: THREE.DoubleSide });

  const homeBannerTex = createSupporterBannerTexture(homeTeam.flagColors, homeTeam.name);
  const awayBannerTex = createSupporterBannerTexture(awayTeam.flagColors, awayTeam.name);
  const homeBannerMat = makePS1Lambert({ map: homeBannerTex });
  const awayBannerMat = makePS1Lambert({ map: awayBannerTex });

  disposables.push(
    homeCrowdTexA, homeCrowdTexB, awayCrowdTexA, awayCrowdTexB, homeCrowdMat, awayCrowdMat,
    concreteMat, darkTunnelMat, roofMat,
    homeFlagTex, awayFlagTex, homeFlagMat, awayFlagMat,
    homeBannerTex, awayBannerTex, homeBannerMat, awayBannerMat
  );

  const trackOffset = stadium.hasTrack ? 5.5 : 0;
  const tierHeight = stadium.tiers === 3 ? 16 : stadium.tiers === 2 ? 12 : 8;
  const tierDepth = stadium.tiers === 3 ? 21 : stadium.tiers === 2 ? 16 : 11;

  const addWavingBandeirao = (
    parent: THREE.Group,
    localX: number,
    localY: number,
    localZ: number,
    flagW: number,
    flagH: number,
    tiltZ: number,
    mat: THREE.MeshLambertMaterial,
    idx: number
  ) => {
    const holder = new THREE.Group();
    holder.position.set(localX, localY, localZ);
    holder.rotation.z = tiltZ;

    const poleH = flagH + 2.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, poleH, 5), poleMat);
    pole.position.y = poleH / 2;
    holder.add(pole);

    const fGeo = new THREE.PlaneGeometry(flagW, flagH, 8, 4);
    const fMesh = new THREE.Mesh(fGeo, mat);
    fMesh.position.set(flagW / 2, poleH - flagH / 2 - 0.1, 0.04);
    holder.add(fMesh);
    parent.add(holder);

    const restPos = new Float32Array((fGeo.attributes.position as THREE.BufferAttribute).array as Float32Array);
    disposables.push(fGeo);
    wavingFlags.push({
      mesh: fMesh,
      geo: fGeo,
      restPos,
      phaseOffset: idx * 1.37,
      speed: 3.4 + (idx % 3) * 0.7,
    });
  };

  const buildStand = (
    length: number,
    posX: number,
    posZ: number,
    rotY: number,
    hasRoof: boolean,
    teamSide: 'home' | 'away' | 'mixed',
    hasTunnel: boolean
  ) => {
    const sg = new THREE.Group();
    sg.position.set(posX, 0, posZ);
    sg.rotation.y = rotY;

    const slopeLen = Math.hypot(tierDepth, tierHeight);
    const slopeAngle = Math.atan2(tierHeight, tierDepth);
    if (teamSide === 'mixed') {
      // Split sidelines: left half Home fans, right half Away fans!
      const leftCrowd = new THREE.Mesh(new THREE.PlaneGeometry(length / 2, slopeLen), homeCrowdMat);
      leftCrowd.position.set(-length / 4, tierHeight / 2 + 1.4, -tierDepth / 2);
      leftCrowd.rotation.x = -(Math.PI / 2 - slopeAngle);
      const rightCrowd = new THREE.Mesh(new THREE.PlaneGeometry(length / 2, slopeLen), awayCrowdMat);
      rightCrowd.position.set(length / 4, tierHeight / 2 + 1.4, -tierDepth / 2);
      rightCrowd.rotation.x = -(Math.PI / 2 - slopeAngle);
      sg.add(leftCrowd, rightCrowd);
    } else {
      const crowdPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(length, slopeLen),
        teamSide === 'home' ? homeCrowdMat : awayCrowdMat
      );
      crowdPlane.position.set(0, tierHeight / 2 + 1.4, -tierDepth / 2);
      crowdPlane.rotation.x = -(Math.PI / 2 - slopeAngle);
      sg.add(crowdPlane);
    }

    // Concrete barrier wall
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(length, 2.3, 0.8), concreteMat);
    frontWall.position.set(0, 1.15, 0);
    sg.add(frontWall);

    // Horizontal supporter cloth banners ("faixas") hung across concrete front wall!
    if (teamSide === 'mixed') {
      const bLeft = new THREE.Mesh(new THREE.BoxGeometry(length * 0.44, 1.05, 0.86), homeBannerMat);
      bLeft.position.set(-length * 0.24, 1.45, 0.05);
      const bRight = new THREE.Mesh(new THREE.BoxGeometry(length * 0.44, 1.05, 0.86), awayBannerMat);
      bRight.position.set(length * 0.24, 1.45, 0.05);
      sg.add(bLeft, bRight);
    } else {
      const bMat = teamSide === 'home' ? homeBannerMat : awayBannerMat;
      const banner1 = new THREE.Mesh(new THREE.BoxGeometry(length * 0.38, 1.05, 0.86), bMat);
      banner1.position.set(-length * 0.26, 1.45, 0.05);
      const banner2 = new THREE.Mesh(new THREE.BoxGeometry(length * 0.38, 1.05, 0.86), bMat);
      banner2.position.set(length * 0.26, 1.45, 0.05);
      sg.add(banner1, banner2);
    }

    // Recessed concrete-framed stadium entry vomitory behind goal
    if (hasTunnel) {
      const tunnelFrame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.0, 2.0), concreteMat);
      tunnelFrame.position.set(0, 1.8, -1.6);
      sg.add(tunnelFrame);
      const tunnel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.3, 1.4), darkTunnelMat);
      tunnel.position.set(0, 1.5, -1.0);
      sg.add(tunnel);
    }

    // Giant waving team flags (bandeirões) rising across the stands!
    const flagCount = length > 90 ? 6 : 5;
    for (let i = 0; i < flagCount; i++) {
      const frac = (i + 0.5) / flagCount - 0.5;
      const fx = frac * length * 0.78;
      // Avoid blocking center tunnel
      if (hasTunnel && Math.abs(fx) < 5) continue;
      const depthFrac = 0.28 + (i % 3) * 0.24;
      const fy = 2.0 + tierHeight * depthFrac;
      const fz = -tierDepth * depthFrac;
      const isBig = i % 2 === 0;
      const fMat =
        teamSide === 'home'
          ? homeFlagMat
          : teamSide === 'away'
          ? awayFlagMat
          : fx < 0
          ? homeFlagMat
          : awayFlagMat;
      addWavingBandeirao(
        sg,
        fx,
        fy,
        fz,
        isBig ? 5.2 : 3.2,
        isBig ? 3.2 : 2.0,
        (i % 2 === 0 ? -1 : 1) * 0.22,
        fMat,
        wavingFlags.length
      );
    }

    // Back structural wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(length + 2, tierHeight + 3, 1.5), concreteMat);
    backWall.position.set(0, (tierHeight + 3) / 2, -tierDepth - 0.5);
    sg.add(backWall);

    // 6b. Crowd Camera Flashes & Club-Colored Supporter Smoke Plumes ("fumaças")!
    const flashCount = length > 90 ? 12 : 9;
    for (let i = 0; i < flashCount; i++) {
      const fx = ((i + 0.5) / flashCount - 0.5) * length * 0.88 + (Math.random() - 0.5) * 4;
      const depthFrac = 0.14 + Math.random() * 0.78;
      const fy = 2.4 + tierHeight * depthFrac + 0.5;
      const fz = -tierDepth * depthFrac + 0.65;
      const fMat = new THREE.SpriteMaterial({
        map: flashTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.push(fMat);
      const sp = new THREE.Sprite(fMat);
      sp.position.set(fx, fy, fz);
      sp.scale.set(2.2, 2.2, 1);
      sg.add(sp);
      crowdFlashes.push({
        sprite: sp,
        mat: fMat,
        timer: 0,
        duration: 0.11 + Math.random() * 0.08,
        cooldown: Math.random() * 2.4,
      });
    }

    // Rising translucent club-colored smoke clouds from supporter flares on each stand!
    const smokeClusters = length > 90 ? 4 : 3;
    for (let c = 0; c < smokeClusters; c++) {
      const cx = ((c + 0.5) / smokeClusters - 0.5) * length * 0.72;
      if (hasTunnel && Math.abs(cx) < 6) continue;
      const isHomeCluster = teamSide === 'home' || (teamSide === 'mixed' && cx < 0);
      const teamCols = isHomeCluster ? homeTeam.flagColors : awayTeam.flagColors;
      const smokeCol = teamCols[c % 2 === 0 ? 0 : 1];
      const depthFrac = 0.22 + (c % 2) * 0.22;
      const origin = new THREE.Vector3(cx, 2.6 + tierHeight * depthFrac, -tierDepth * depthFrac + 0.6);

      for (let p = 0; p < 3; p++) {
        const sMat = new THREE.SpriteMaterial({
          map: smokeTex,
          color: smokeCol,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        disposables.push(sMat);
        const sp = new THREE.Sprite(sMat);
        sp.position.copy(origin);
        sg.add(sp);
        const life = 4.2 + Math.random() * 2.2;
        crowdSmokes.push({
          sprite: sp,
          mat: sMat,
          origin: origin.clone(),
          age: Math.random() * life,
          life,
          riseSpeed: 1.9 + Math.random() * 1.1,
          driftX: (Math.random() - 0.5) * 1.4,
          driftZ: 0.35 + Math.random() * 0.5,
          baseScale: 4.5 + Math.random() * 2.5,
        });
      }
    }

    if (hasRoof) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 2, 0.55, tierDepth + 4), roofMat);
      roof.position.set(0, tierHeight + 3.2, -tierDepth / 2 + 1.5);
      roof.rotation.x = 0.06;
      sg.add(roof);
    }

    group.add(sg);
  };

  const hasNorthSouthRoof = stadium.roofStyle !== 'open';
  const hasEndRoof = stadium.roofStyle === 'full' || stadium.roofStyle === 'bowl';

  // North Stand (home left / away right)
  buildStand(118, 0, -(41 + trackOffset), 0, hasNorthSouthRoof, 'mixed', false);
  // South Stand
  buildStand(118, 0, 41 + trackOffset, Math.PI, hasNorthSouthRoof && stadium.tiers < 3, 'mixed', false);
  // West End (Home supporters + bandeirões + tunnel behind goal)
  buildStand(78, -(60 + trackOffset), 0, Math.PI / 2, hasEndRoof, 'home', true);
  // East End (Away supporters + bandeirões + tunnel behind goal)
  buildStand(78, 60 + trackOffset, 0, -Math.PI / 2, hasEndRoof, 'away', true);

  // Corner infills
  if (stadium.roofStyle === 'bowl' || stadium.tiers >= 2) {
    for (const [cx, cz, ry] of [
      [-(58 + trackOffset), -(39 + trackOffset), Math.PI / 4],
      [58 + trackOffset, -(39 + trackOffset), -Math.PI / 4],
      [-(58 + trackOffset), 39 + trackOffset, (3 * Math.PI) / 4],
      [58 + trackOffset, 39 + trackOffset, -(3 * Math.PI) / 4],
    ] as [number, number, number][]) {
      const cBlock = new THREE.Mesh(new THREE.BoxGeometry(18, tierHeight * 0.85, 10), concreteMat);
      cBlock.position.set(cx, (tierHeight * 0.85) / 2, cz);
      cBlock.rotation.y = ry;
      group.add(cBlock);
    }
  }

  // 7. Floodlight Towers
  const floodlightBulbs: THREE.MeshBasicMaterial[] = [];
  const towerMat = new THREE.MeshLambertMaterial({ color: '#b4bcc8' });
  disposables.push(towerMat);

  for (const [tx, tz] of [
    [-64 - trackOffset, -44 - trackOffset],
    [64 + trackOffset, -44 - trackOffset],
    [-64 - trackOffset, 44 + trackOffset],
    [64 + trackOffset, 44 + trackOffset],
  ] as [number, number][]) {
    const h = stadium.floodlightStyle === 'towers' ? 36 : tierHeight + 9;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.85, h, 6), towerMat);
    pole.position.set(tx, h / 2, tz);
    group.add(pole);

    const headMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    floodlightBulbs.push(headMat);
    disposables.push(headMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.2, 1.2), headMat);
    head.position.set(tx, h + 1, tz);
    head.lookAt(0, 0, 0);
    group.add(head);
  }

  // Spring-mass net impact impulse (makes the goal net visibly billow & ripple when the ball strikes it!)
  const tmpLocalPt = new THREE.Vector3();
  const tmpLocalVel = new THREE.Vector3();
  const tmpInvQuat = new THREE.Quaternion();

  const applyNetImpact = (worldPoint: THREE.Vector3, worldVelocity: THREE.Vector3) => {
    for (const panel of netPanels) {
      panel.mesh.updateMatrixWorld();
      tmpLocalPt.copy(worldPoint);
      panel.mesh.worldToLocal(tmpLocalPt);

      const hw = panel.geo.parameters.width / 2 + 1.2;
      const hh = panel.geo.parameters.height / 2 + 1.2;
      if (Math.abs(tmpLocalPt.x) > hw || Math.abs(tmpLocalPt.y) > hh || Math.abs(tmpLocalPt.z) > 1.5) {
        continue;
      }

      panel.mesh.getWorldQuaternion(tmpInvQuat).invert();
      tmpLocalVel.copy(worldVelocity).applyQuaternion(tmpInvQuat);

      const posAttr = panel.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        if (panel.pinned[i]) continue;
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const dist = Math.hypot(vx - tmpLocalPt.x, vy - tmpLocalPt.y);
        if (dist < 2.4) {
          const weight = (1 - dist / 2.4) * 0.42;
          panel.vel[i * 3] += tmpLocalVel.x * weight * 0.25;
          panel.vel[i * 3 + 1] += tmpLocalVel.y * weight * 0.25;
          panel.vel[i * 3 + 2] += tmpLocalVel.z * weight;
          panel.activeEnergy = 1.0;
        }
      }
    }
  };

  const updateDynamicElements = (dt: number, timeSec: number, hypeLevel = 0.45) => {
    // 1. Animate giant waving supporter flags ("bandeirões")
    for (const wf of wavingFlags) {
      const posAttr = wf.geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const rest = wf.restPos;
      const halfW = wf.geo.parameters.width / 2;
      for (let i = 0; i < posAttr.count; i++) {
        const rx = rest[i * 3];
        const ry = rest[i * 3 + 1];
        const distFromPole = Math.max(0, (rx + halfW) / wf.geo.parameters.width);
        const wave =
          Math.sin(timeSec * wf.speed - distFromPole * 4.5 + wf.phaseOffset) * 0.55 * distFromPole +
          Math.sin(timeSec * (wf.speed * 1.6) + ry * 0.8 + wf.phaseOffset) * 0.14 * distFromPole;
        arr[i * 3 + 2] = rest[i * 3 + 2] + wave;
      }
      posAttr.needsUpdate = true;
    }

    // 2. Twinkling crowd camera flashes across all stands (intensifies during stadium intro & goals!)
    const flashRate = 0.55 + hypeLevel * 2.2;
    for (const fl of crowdFlashes) {
      if (fl.timer > 0) {
        fl.timer -= dt;
        const p = Math.max(0, fl.timer / fl.duration);
        fl.mat.opacity = Math.sin(p * Math.PI) * 0.95;
        const sc = 1.6 + (1 - p) * 2.1;
        fl.sprite.scale.set(sc, sc, 1);
      } else {
        fl.mat.opacity = 0;
        fl.cooldown -= dt * flashRate;
        if (fl.cooldown <= 0) {
          fl.duration = 0.10 + Math.random() * 0.09;
          fl.timer = fl.duration;
          fl.cooldown = 0.55 + Math.random() * 3.8;
        }
      }
    }

    // 3. Rising club-colored supporter smoke plumes ("fumaças")
    const smokeMaxOpacity = 0.16 + hypeLevel * 0.34;
    for (const sm of crowdSmokes) {
      sm.age += dt;
      if (sm.age >= sm.life) sm.age -= sm.life;
      const u = sm.age / sm.life;
      sm.sprite.position.set(
        sm.origin.x + sm.driftX * sm.age + Math.sin(timeSec * 0.9 + sm.origin.x) * 0.8 * u,
        sm.origin.y + sm.riseSpeed * sm.age,
        sm.origin.z + sm.driftZ * sm.age
      );
      const sc = sm.baseScale * (0.65 + u * 2.3);
      sm.sprite.scale.set(sc, sc, 1);
      // Fade in smoothly then dissipate into stadium sky
      const fade = u < 0.2 ? u / 0.2 : (1 - u) / 0.8;
      sm.mat.opacity = Math.max(0, fade * smokeMaxOpacity);
    }

    // 4. Update spring-mass deformable goal nets!
    const stiffness = 42;
    const damping = Math.pow(0.06, dt);
    for (const panel of netPanels) {
      if (panel.activeEnergy <= 0.002) continue;
      const posAttr = panel.geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      let maxMotion = 0;

      for (let i = 0; i < posAttr.count; i++) {
        if (panel.pinned[i]) continue;
        const idx = i * 3;
        for (let c = 0; c < 3; c++) {
          const disp = arr[idx + c] - panel.restPos[idx + c];
          panel.vel[idx + c] = (panel.vel[idx + c] - disp * stiffness * dt) * damping;
          arr[idx + c] += panel.vel[idx + c] * dt;
          // Clamp max billow stretch
          const maxStretch = c === 2 ? 1.15 : 0.35;
          const clampedDisp = Math.max(-maxStretch, Math.min(maxStretch, arr[idx + c] - panel.restPos[idx + c]));
          arr[idx + c] = panel.restPos[idx + c] + clampedDisp;
          maxMotion = Math.max(maxMotion, Math.abs(clampedDisp) + Math.abs(panel.vel[idx + c]) * 0.08);
        }
      }
      panel.activeEnergy = maxMotion;
      posAttr.needsUpdate = true;
    }
  };

  return {
    group,
    homeCrowdMat,
    awayCrowdMat,
    homeCrowdTexA,
    homeCrowdTexB,
    awayCrowdTexA,
    awayCrowdTexB,
    floodlightBulbs,
    cornerFlags,
    applyNetImpact,
    updateDynamicElements,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
