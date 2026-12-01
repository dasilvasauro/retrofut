import * as THREE from 'three';
import {
  BallData,
  FlagPattern,
  KitDesign,
  PlayerAppearance,
  StadiumData,
  TurfPattern,
  WeatherType,
} from '../data/types';
import { assetStore } from './assetLoader';

function makeNearestTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function makeCrispPS1Texture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16) || 64,
    parseInt(c.slice(2, 4), 16) || 110,
    parseInt(c.slice(4, 6), 16) || 50,
  ];
}

// Blend any stadium tint toward realistic natural olive-emerald grass (Winning Eleven 2002 palette)
function naturalGrassColor(tintHex: string, lightMult: number): string {
  const [tr, tg, tb] = hexToRgb(tintHex);
  const baseR = 76;
  const baseG = 114;
  const baseB = 54;
  const r = Math.min(255, Math.max(0, Math.round((baseR * 0.72 + tr * 0.28) * lightMult)));
  const g = Math.min(255, Math.max(0, Math.round((baseG * 0.72 + tg * 0.28) * lightMult)));
  const b = Math.min(255, Math.max(0, Math.round((baseB * 0.72 + tb * 0.28) * lightMult)));
  return `rgb(${r},${g},${b})`;
}

// Draw team flag onto a 2D canvas context (used for giant 3D waving flags & stadium banners)
function drawFlagToCtx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  colors: [string, string, string],
  pattern: FlagPattern
): void {
  const [c1, c2, c3] = colors;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, w, h);

  switch (pattern) {
    case 'vertical_tricolor':
      ctx.fillStyle = c1; ctx.fillRect(0, 0, w / 3, h);
      ctx.fillStyle = c2; ctx.fillRect(w / 3, 0, w / 3, h);
      ctx.fillStyle = c3; ctx.fillRect((2 * w) / 3, 0, w / 3 + 1, h);
      break;
    case 'horizontal_tricolor':
      ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h / 3);
      ctx.fillStyle = c2; ctx.fillRect(0, h / 3, w, h / 3);
      ctx.fillStyle = c3; ctx.fillRect(0, (2 * h) / 3, w, h / 3 + 1);
      break;
    case 'bicolor_v':
      ctx.fillStyle = c1; ctx.fillRect(0, 0, w / 2, h);
      ctx.fillStyle = c2; ctx.fillRect(w / 2, 0, w / 2, h);
      ctx.fillStyle = c3; ctx.fillRect(w * 0.46, 0, w * 0.08, h);
      break;
    case 'bicolor_h':
      ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h / 2);
      ctx.fillStyle = c2; ctx.fillRect(0, h / 2, w, h / 2);
      ctx.fillStyle = c3; ctx.fillRect(0, h * 0.45, w, h * 0.1);
      break;
    case 'diagonal':
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(w, 0); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c3;
      ctx.beginPath(); ctx.moveTo(0, h * 0.8); ctx.lineTo(w * 0.8, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.2); ctx.lineTo(w * 0.2, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      break;
    case 'cross':
      ctx.fillStyle = c2;
      ctx.fillRect(w * 0.38, 0, w * 0.24, h);
      ctx.fillRect(0, h * 0.34, w, h * 0.32);
      ctx.fillStyle = c3;
      ctx.fillRect(w * 0.44, 0, w * 0.12, h);
      ctx.fillRect(0, h * 0.42, w, h * 0.16);
      break;
    case 'stripes':
      ctx.fillStyle = c2;
      for (let i = 0; i < 4; i++) ctx.fillRect(i * (w / 4) + w * 0.12, 0, w * 0.12, h);
      ctx.fillStyle = c3;
      ctx.fillRect(0, h * 0.82, w, h * 0.18);
      break;
    case 'quarters':
      ctx.fillStyle = c2;
      ctx.fillRect(w / 2, 0, w / 2, h / 2);
      ctx.fillRect(0, h / 2, w / 2, h / 2);
      ctx.fillStyle = c3;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.18, 0, Math.PI * 2); ctx.fill();
      break;
  }

  // Subtle fabric weave shadow lines for PS1 realism
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}

export function createFlagTexture(colors: [string, string, string], pattern: FlagPattern): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 40;
  const ctx = canvas.getContext('2d')!;
  drawFlagToCtx(ctx, 64, 40, colors, pattern);
  return makeCrispPS1Texture(canvas);
}

// Create horizontal supporter cloth banner ("faixa") with team colors & club code
export function createSupporterBannerTexture(
  colors: [string, string, string],
  teamName: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const [c1, c2, c3] = colors;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = c2;
  ctx.fillRect(0, 0, 256, 5);
  ctx.fillRect(0, 27, 256, 5);
  ctx.fillStyle = c3;
  ctx.fillRect(0, 5, 22, 22);
  ctx.fillRect(234, 5, 22, 22);

  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';
  ctx.fillText(teamName.toUpperCase().slice(0, 18), 129, 17);
  ctx.fillStyle = c2 === c1 ? '#ffffff' : c2;
  ctx.fillText(teamName.toUpperCase().slice(0, 18), 128, 16);
  return makeCrispPS1Texture(canvas, 2, 1);
}

// Generate SVG markup for a team's flag (used in menus, team select flag grid, HUD scoreboard)
export function renderFlagSVG(colors: [string, string, string], pattern: FlagPattern, width = 34, height = 21): string {
  const [c1, c2, c3] = colors;
  let shapes = '';
  switch (pattern) {
    case 'vertical_tricolor':
      shapes = `<rect width="34" height="60" fill="${c1}"/><rect x="33" width="34" height="60" fill="${c2}"/><rect x="66" width="34" height="60" fill="${c3}"/>`;
      break;
    case 'horizontal_tricolor':
      shapes = `<rect width="100" height="20" fill="${c1}"/><rect y="20" width="100" height="20" fill="${c2}"/><rect y="40" width="100" height="20" fill="${c3}"/>`;
      break;
    case 'bicolor_v':
      shapes = `<rect width="50" height="60" fill="${c1}"/><rect x="50" width="50" height="60" fill="${c2}"/><rect x="46" width="8" height="60" fill="${c3}"/>`;
      break;
    case 'bicolor_h':
      shapes = `<rect width="100" height="30" fill="${c1}"/><rect y="30" width="100" height="30" fill="${c2}"/><rect y="27" width="100" height="6" fill="${c3}"/>`;
      break;
    case 'diagonal':
      shapes = `<rect width="100" height="60" fill="${c1}"/><polygon points="0,60 100,0 100,60" fill="${c2}"/><polygon points="0,48 80,0 100,0 100,12 20,60 0,60" fill="${c3}"/>`;
      break;
    case 'cross':
      shapes = `<rect width="100" height="60" fill="${c1}"/><rect x="38" width="24" height="60" fill="${c2}"/><rect y="20" width="100" height="20" fill="${c2}"/><rect x="44" width="12" height="60" fill="${c3}"/><rect y="25" width="100" height="10" fill="${c3}"/>`;
      break;
    case 'stripes':
      shapes = `<rect width="100" height="60" fill="${c1}"/>` +
        [0, 1, 2, 3].map((i) => `<rect x="${i * 25 + 12}" width="12" height="60" fill="${c2}"/>`).join('') +
        `<rect y="50" width="100" height="10" fill="${c3}"/>`;
      break;
    case 'quarters':
      shapes = `<rect width="50" height="30" fill="${c1}"/><rect x="50" width="50" height="30" fill="${c2}"/><rect y="30" width="50" height="30" fill="${c2}"/><rect x="50" y="30" width="50" height="30" fill="${c1}"/><circle cx="50" cy="30" r="10" fill="${c3}"/>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60" width="${width}" height="${height}" style="border:1px solid rgba(255,255,255,0.45);display:inline-block;vertical-align:middle;flex-shrink:0;">${shapes}</svg>`;
}

// Real photographic Nano Banana stadium grass tiled seamlessly under FIFA pitch markings!
export function createPitchTexture(
  turfPattern: TurfPattern,
  grassTint: string,
  weather: WeatherType
): THREE.CanvasTexture {
  const w = 1024;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const rainDarken = weather === 'rain' ? 0.78 : weather === 'cloudy' ? 0.9 : 1.0;

  if (assetStore.grassImage) {
    // Tile the photographic Nano Banana turf across the pitch (3x2 tiles)
    const tileW = 342;
    const tileH = 340;
    for (let ty = 0; ty < h; ty += tileH) {
      for (let tx = 0; tx < w; tx += tileW) {
        ctx.drawImage(assetStore.grassImage, tx, ty, tileW, tileH);
      }
    }
    // Subtle mowing pattern contrast overlay per stadium
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    if (turfPattern === 'stripes_v') {
      const bands = 12;
      const bh = h / bands;
      for (let i = 0; i < bands; i += 2) ctx.fillRect(0, Math.floor(i * bh), w, Math.ceil(bh));
    } else if (turfPattern === 'checkered') {
      const cw = w / 16;
      const ch = h / 10;
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 16; c++) {
          if ((r + c) % 2 === 0) ctx.fillRect(Math.floor(c * cw), Math.floor(r * ch), Math.ceil(cw), Math.ceil(ch));
        }
      }
    } else if (turfPattern === 'diagonal') {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(Math.PI / 6);
      for (let x = -w; x < w; x += 86) ctx.fillRect(x, -h, 43, h * 2);
      ctx.restore();
    }
    if (rainDarken < 1) {
      ctx.fillStyle = `rgba(10, 18, 12, ${(1 - rainDarken).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    const baseLight = naturalGrassColor(grassTint, 1.07 * rainDarken);
    const baseDark = naturalGrassColor(grassTint, 0.93 * rainDarken);
    ctx.fillStyle = baseLight;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = baseDark;
    const bw = w / 18;
    for (let i = 0; i < 18; i += 2) ctx.fillRect(Math.floor(i * bw), 0, Math.ceil(bw), h);
  }

  // Realistic subtle turf wear near goalmouths & penalty spots
  ctx.fillStyle = 'rgba(92, 78, 46, 0.16)';
  ctx.beginPath(); ctx.ellipse(52, h / 2, 22, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(w - 52, h / 2, 22, 42, 0, 0, Math.PI * 2); ctx.fill();

  // Exact FIFA markings (105m x 68m inside 113m x 76m plane -> 4m turf margin on all sides)
  const mx = Math.round((4 / 113) * w);
  const my = Math.round((4 / 76) * h);
  const pw = w - mx * 2;
  const ph = h - my * 2;
  const pxPerMeterX = pw / 105;
  const pxPerMeterY = ph / 68;

  ctx.strokeStyle = weather === 'rain' ? 'rgba(215,225,220,0.78)' : 'rgba(232,238,232,0.88)';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2.6;

  ctx.strokeRect(mx, my, pw, ph);
  ctx.beginPath(); ctx.moveTo(w / 2, my); ctx.lineTo(w / 2, my + ph); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(w / 2, h / 2, 9.15 * pxPerMeterX, 9.15 * pxPerMeterY, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 3, 0, Math.PI * 2); ctx.fill();

  const penW = 16.5 * pxPerMeterX;
  const penH = 40.32 * pxPerMeterY;
  const sixW = 5.5 * pxPerMeterX;
  const sixH = 18.32 * pxPerMeterY;
  const penSpotDist = 11 * pxPerMeterX;
  const arcR = 9.15 * pxPerMeterX;

  ctx.strokeRect(mx, h / 2 - penH / 2, penW, penH);
  ctx.strokeRect(mx, h / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath(); ctx.arc(mx + penSpotDist, h / 2, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + penSpotDist, h / 2, arcR, -0.92, 0.92); ctx.stroke();

  ctx.strokeRect(mx + pw - penW, h / 2 - penH / 2, penW, penH);
  ctx.strokeRect(mx + pw - sixW, h / 2 - sixH / 2, sixW, sixH);
  ctx.beginPath(); ctx.arc(mx + pw - penSpotDist, h / 2, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + pw - penSpotDist, h / 2, arcR, Math.PI - 0.92, Math.PI + 0.92); ctx.stroke();

  const cr = 1.4 * pxPerMeterX;
  ctx.beginPath(); ctx.arc(mx, my, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx + pw, my, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx, my + ph, cr, -Math.PI / 2, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx + pw, my + ph, cr, Math.PI, Math.PI * 1.5); ctx.stroke();

  return makeNearestTexture(canvas);
}

const shirtTexCache = new Map<string, THREE.CanvasTexture>();
const shortsTexCache = new Map<string, THREE.CanvasTexture>();
const sleeveTexCache = new Map<string, THREE.CanvasTexture>();

function drawFabricWeave(ctx: CanvasRenderingContext2D, w: number, h: number, intensity = 0.055): void {
  // Subtle PS1 breathable athletic polyester weave grain
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${intensity.toFixed(3)})` : `rgba(0,0,0,${(intensity * 1.15).toFixed(3)})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? `rgba(255,255,255,${(intensity * 0.65).toFixed(3)})` : `rgba(0,0,0,${(intensity * 0.75).toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

function drawClothFold(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  width: number,
  darkAlpha = 0.22,
  lightAlpha = 0.14
): void {
  // Highlight ridge next to crease shadow creates realistic athletic cloth fold depth!
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(0,0,0,${darkAlpha})`;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255,255,255,${lightAlpha})`;
  ctx.lineWidth = Math.max(1, width * 0.55);
  ctx.beginPath();
  ctx.moveTo(x0, y0 - width * 0.55);
  ctx.quadraticCurveTo(cx, cy - width * 0.55, x1, y1 - width * 0.55);
  ctx.stroke();
  ctx.restore();
}

// Single unified wrap-around PS1 torso jersey texture with realistic fabric weave, folds & creases!
// U = 0.5 (x=w/2) is exact +Z FRONT chest + crest; U = 0.0/1.0 is exact -Z BACK + jersey number!
export function createWrapJerseyTexture(kit: KitDesign, jerseyNumber: number): THREE.CanvasTexture {
  const key = `wrap2_${kit.shirtPrimary}_${kit.shirtSecondary}_${kit.shirtAccent}_${kit.pattern}_${kit.numberColor}_${jerseyNumber}`;
  const cached = shirtTexCache.get(key);
  if (cached) return cached;

  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = kit.shirtPrimary;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = kit.shirtSecondary;
  switch (kit.pattern) {
    case 'vertical_stripes':
      for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 8, h);
      break;
    case 'horizontal_hoops':
      for (let y = 0; y < h; y += 26) ctx.fillRect(0, y, w, 13);
      break;
    case 'diagonal_sash':
      ctx.beginPath();
      ctx.moveTo(42, 0); ctx.lineTo(56, 0); ctx.lineTo(86, h); ctx.lineTo(72, h);
      ctx.closePath(); ctx.fill();
      break;
    case 'halves':
      ctx.fillRect(w / 2, 0, w / 2, h);
      break;
    case 'chest_band':
      ctx.fillRect(0, 40, w, 30);
      ctx.fillStyle = kit.shirtAccent;
      ctx.fillRect(0, 35, w, 5);
      ctx.fillRect(0, 70, w, 5);
      break;
    case 'chevron':
      ctx.beginPath();
      ctx.moveTo(36, 26); ctx.lineTo(64, 58); ctx.lineTo(92, 26);
      ctx.lineTo(92, 46); ctx.lineTo(64, 78); ctx.lineTo(36, 46);
      ctx.closePath(); ctx.fill();
      break;
    case 'pinstripes':
      for (let x = 4; x < w; x += 8) ctx.fillRect(x, 0, 2, h);
      break;
    case 'sleeves':
      ctx.fillRect(24, 0, 14, h);
      ctx.fillRect(90, 0, 14, h);
      break;
    default:
      ctx.fillStyle = kit.shirtAccent;
      ctx.fillRect(0, 0, w, 7);
      break;
  }

  // 1. Breathable jersey micro-weave texture
  drawFabricWeave(ctx, w, h, 0.05);

  // 2. Collar trim & anatomical side torso contour shadows
  ctx.fillStyle = kit.shirtAccent;
  ctx.fillRect(0, 0, w, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 9, w, 2);

  const sideGradL = ctx.createLinearGradient(20, 0, 40, 0);
  sideGradL.addColorStop(0, 'rgba(0,0,0,0.02)');
  sideGradL.addColorStop(0.5, 'rgba(0,0,0,0.24)');
  sideGradL.addColorStop(1, 'rgba(0,0,0,0.02)');
  ctx.fillStyle = sideGradL;
  ctx.fillRect(20, 0, 20, h);

  const sideGradR = ctx.createLinearGradient(88, 0, 108, 0);
  sideGradR.addColorStop(0, 'rgba(0,0,0,0.02)');
  sideGradR.addColorStop(0.5, 'rgba(0,0,0,0.24)');
  sideGradR.addColorStop(1, 'rgba(0,0,0,0.02)');
  ctx.fillStyle = sideGradR;
  ctx.fillRect(88, 0, 20, h);

  // 3. Realistic diagonal cloth creases & folds across chest, ribs, waist & back!
  drawClothFold(ctx, 36, 28, 49, 39, 60, 44, 2.4, 0.24, 0.16);
  drawClothFold(ctx, 92, 28, 79, 39, 68, 44, 2.4, 0.24, 0.16);
  drawClothFold(ctx, 34, 54, 48, 66, 63, 72, 2.6, 0.22, 0.14);
  drawClothFold(ctx, 94, 56, 80, 68, 66, 75, 2.6, 0.22, 0.14);
  drawClothFold(ctx, 40, 82, 54, 92, 74, 96, 2.2, 0.22, 0.12);
  drawClothFold(ctx, 88, 86, 72, 98, 52, 104, 2.2, 0.20, 0.12);

  // Waistband tuck pleats (vertical folds where jersey tucks into shorts!)
  for (let px = 8; px < w; px += 12) {
    drawClothFold(ctx, px, 100, px + (px % 24 === 0 ? 2 : -2), 112, px, 127, 2.2, 0.26, 0.12);
  }

  // Back shoulder-blade drapery folds
  drawClothFold(ctx, 24, 26, 14, 42, 4, 52, 2.4, 0.20, 0.13);
  drawClothFold(ctx, 104, 26, 114, 42, 124, 52, 2.4, 0.20, 0.13);
  drawClothFold(ctx, 22, 78, 12, 90, 2, 96, 2.2, 0.22, 0.11);
  drawClothFold(ctx, 106, 78, 116, 90, 126, 96, 2.2, 0.22, 0.11);

  // Subtle waist hem shadow
  const hemGrad = ctx.createLinearGradient(0, h - 18, 0, h);
  hemGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hemGrad.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = hemGrad;
  ctx.fillRect(0, h - 18, w, 18);

  // Front crest on left chest (x ~ 74, y ~ 26)
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(73, 27, 9, 11);
  ctx.fillStyle = kit.shirtAccent;
  ctx.fillRect(72, 26, 9, 11);
  ctx.fillStyle = kit.shirtSecondary;
  ctx.fillRect(74, 28, 5, 7);

  // Back jersey number: centered on seam U=0.0/1.0!
  ctx.font = 'bold 48px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numStr = String(jerseyNumber);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(numStr, 1.5, 64);
  ctx.fillText(numStr, w + 1.5, 64);
  ctx.fillStyle = kit.numberColor;
  ctx.fillText(numStr, 0, 62);
  ctx.fillText(numStr, w, 62);

  const tex = makeCrispPS1Texture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  shirtTexCache.set(key, tex);
  return tex;
}

// Textured athletic shorts with fabric weave, elastic waistband creases, and diagonal thigh folds!
export function createShortsTexture(kit: KitDesign): THREE.CanvasTexture {
  const key = `shorts_${kit.shorts}_${kit.shirtSecondary}_${kit.shirtAccent}`;
  const cached = shortsTexCache.get(key);
  if (cached) return cached;

  const w = 64;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = kit.shorts;
  ctx.fillRect(0, 0, w, h);

  drawFabricWeave(ctx, w, h, 0.048);

  // Elastic waistband ridge + gathers
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, w, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 7, w, 2);

  // Diagonal athletic shorts folds & thigh creases
  drawClothFold(ctx, 6, 12, 16, 26, 28, 34, 2.2, 0.25, 0.14);
  drawClothFold(ctx, 58, 12, 46, 28, 34, 38, 2.2, 0.25, 0.14);
  drawClothFold(ctx, 12, 34, 24, 46, 40, 52, 2.0, 0.22, 0.12);
  drawClothFold(ctx, 50, 32, 38, 44, 20, 50, 2.0, 0.22, 0.12);
  for (let px = 4; px < w; px += 10) {
    drawClothFold(ctx, px, 2, px + 1, 14, px - 1, 22, 1.5, 0.22, 0.10);
  }

  // Bottom hem shadow + subtle stitch trim
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.fillRect(0, h - 6, w, 6);
  ctx.fillStyle = kit.shirtAccent;
  ctx.globalAlpha = 0.45;
  ctx.fillRect(0, h - 8, w, 2);
  ctx.globalAlpha = 1;

  const tex = makeCrispPS1Texture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  shortsTexCache.set(key, tex);
  return tex;
}

// Textured short sleeves with shoulder seam, bicep fold creases, and cuff hem!
export function createSleeveTexture(kit: KitDesign): THREE.CanvasTexture {
  const baseCol = kit.pattern === 'sleeves' ? kit.shirtSecondary : kit.shirtPrimary;
  const key = `sleeve_${baseCol}_${kit.shirtAccent}`;
  const cached = sleeveTexCache.get(key);
  if (cached) return cached;

  const w = 64;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseCol;
  ctx.fillRect(0, 0, w, h);
  drawFabricWeave(ctx, w, h, 0.048);

  drawClothFold(ctx, 8, 14, 24, 26, 42, 22, 2.0, 0.24, 0.14);
  drawClothFold(ctx, 14, 34, 32, 42, 54, 36, 2.0, 0.24, 0.14);

  // Sleeve cuff trim
  ctx.fillStyle = kit.shirtAccent;
  ctx.fillRect(0, h - 7, w, 5);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, h - 2, w, 2);

  const tex = makeCrispPS1Texture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  sleeveTexCache.set(key, tex);
  return tex;
}

export function createJerseyTexture(kit: KitDesign, jerseyNumber: number, _side: 'front' | 'back'): THREE.CanvasTexture {
  return createWrapJerseyTexture(kit, jerseyNumber);
}

export type FaceEmotion = 'neutral' | 'complain' | 'pain' | 'disappointed' | 'celebrate';
const faceTexCache = new Map<string, THREE.CanvasTexture>();

// Realistic Nano Banana 2D PS1 face texture with seamless edge feathering into the player's matched 3D skin tone!
export function createFaceTexture(app: PlayerAppearance, emotion: FaceEmotion = 'neutral'): THREE.CanvasTexture {
  const matchedSkin = assetStore.getMatchedSkinColor(app.faceId, app.skinColor);
  const key = `nb2_${app.faceId}_${matchedSkin}_${emotion}`;
  const cached = faceTexCache.get(key);
  if (cached) return cached;

  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  // Fill entire background with exact sampled 3D skin tone so borders disappear seamlessly into head/ears/neck!
  ctx.fillStyle = matchedSkin;
  ctx.fillRect(0, 0, s, s);

  const faceImg = assetStore.faceImages.get(app.faceId);
  if (faceImg) {
    // Prepare feathered face layer on offscreen canvas so outer temples/cheeks/chin dissolve smoothly into matchedSkin!
    const tmp = document.createElement('canvas');
    tmp.width = s;
    tmp.height = s;
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(faceImg, 0, 0, s, s);

    // Elliptical alpha feather mask: keeps eyes, brows, nose, mouth, and beard 100% crisp while blending outer 20% seam!
    tctx.globalCompositeOperation = 'destination-in';
    const maskGrad = tctx.createRadialGradient(s * 0.5, s * 0.52, s * 0.28, s * 0.5, s * 0.52, s * 0.52);
    maskGrad.addColorStop(0.0, 'rgba(255,255,255,1)');
    maskGrad.addColorStop(0.68, 'rgba(255,255,255,1)');
    maskGrad.addColorStop(0.88, 'rgba(255,255,255,0.45)');
    maskGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    tctx.fillStyle = maskGrad;
    tctx.fillRect(0, 0, s, s);

    ctx.drawImage(tmp, 0, 0);

    // Subtle non-intrusive PS1 lighting mood shift per emotion (mouth remains 100% static/closed!)
    if (emotion === 'complain') {
      ctx.fillStyle = 'rgba(180, 45, 25, 0.14)';
      ctx.fillRect(0, 0, s, s);
    } else if (emotion === 'pain') {
      ctx.fillStyle = 'rgba(30, 18, 12, 0.22)';
      ctx.fillRect(0, 0, s, s);
    } else if (emotion === 'disappointed') {
      ctx.fillStyle = 'rgba(20, 35, 65, 0.18)';
      ctx.fillRect(0, 0, s, s);
    }
  }

  const tex = makeCrispPS1Texture(canvas);
  faceTexCache.set(key, tex);
  return tex;
}

export function createBallTexture(ball: BallData): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = ball.primaryColor;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = ball.secondaryColor;
  if (ball.pattern === 'classic_hex') {
    for (let y = 8; y < h; y += 18) {
      for (let x = ((y / 18) % 2) * 14; x < w; x += 28) {
        ctx.beginPath(); ctx.arc(x, y, 6.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (ball.pattern === 'tricolor') {
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = ball.secondaryColor; ctx.fillRect(x, 12, 12, 40);
      ctx.fillStyle = ball.accentColor; ctx.fillRect(x + 12, 18, 8, 28);
    }
  } else if (ball.pattern === 'star') {
    for (let x = 16; x < w; x += 32) {
      ctx.fillRect(x - 6, 20, 12, 12); ctx.fillRect(x - 2, 14, 4, 24); ctx.fillRect(x - 10, 24, 20, 4);
    }
    ctx.fillStyle = ball.accentColor; ctx.fillRect(0, 29, w, 4);
  } else if (ball.pattern === 'retro_rings' || ball.pattern === 'gold_cup') {
    ctx.strokeStyle = ball.secondaryColor; ctx.lineWidth = 5;
    for (let x = 16; x < w; x += 32) {
      ctx.beginPath(); ctx.arc(x, 32, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = ball.accentColor; ctx.fillRect(x - 4, 28, 8, 8);
    }
  } else {
    for (let x = 0; x < w; x += 24) ctx.fillRect(x, 0, 8, h);
    ctx.fillStyle = ball.accentColor; ctx.fillRect(0, 26, w, 12);
  }

  return makeCrispPS1Texture(canvas);
}

// Club-color-treated realistic photographic stadium crowd texture!
// Applies realistic color grading + supporter jersey clusters matching the club/national team colors!
export function createCrowdTexture(
  _stadium: StadiumData,
  teamColors: [string, string, string],
  secondaryColors: [string, string, string],
  frame = 0
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (assetStore.crowdImage) {
    ctx.drawImage(assetStore.crowdImage, 0, frame === 1 ? -2 : 0, w, h + 3);

    // 1. Subtle club-color photographic color wash across the spectators (preserve concrete/contrast via multiply/soft-light!)
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = teamColors[0];
    ctx.globalAlpha = 0.24;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 2. Dense individual spectator jerseys/scarves wearing primary & secondary club colors!
    const supporterCols = [teamColors[0], teamColors[0], teamColors[1], teamColors[2], secondaryColors[0]];
    for (let i = 0; i < 1400; i++) {
      const sx = (i * 1997 + (i % 7) * 31) % w;
      const sy = (i * 991 + (i % 13) * 19) % h;
      // Skip concrete terrace dividers (rough bands)
      if (sy % 64 < 6) continue;
      ctx.fillStyle = supporterCols[i % supporterCols.length];
      ctx.globalAlpha = 0.52;
      ctx.fillRect(sx, sy, 3 + (i % 2), 4);
    }
    ctx.globalAlpha = 1;
    return makeCrispPS1Texture(canvas, 3, 1);
  }

  ctx.fillStyle = '#1b181c';
  ctx.fillRect(0, 0, w, h);
  return makeCrispPS1Texture(canvas, 4, 2);
}

// Winning Eleven style continuous perimeter ad-board strip (royal blue / crisp white retro typography)
export function createAdBoardTexture(stadium: StadiumData): THREE.CanvasTexture {
  const w = 512;
  const h = 44;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const sponsors = [
    { bg: '#1640a8', fg: '#f8fafc', text: 'RETROFUT SPORTS' },
    { bg: '#0f2b75', fg: '#e2e8f0', text: stadium.countryName.toUpperCase() + ' CUP' },
    { bg: '#1d4ed8', fg: '#ffffff', text: 'WORLD SOCCER' },
    { bg: '#112244', fg: '#fde047', text: stadium.city.toUpperCase() },
  ];

  const sw = w / sponsors.length;
  sponsors.forEach((s, i) => {
    ctx.fillStyle = s.bg;
    ctx.fillRect(i * sw, 0, sw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(i * sw, 0, sw, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(i * sw, h - 4, sw, 4);
    ctx.fillStyle = s.fg;
    ctx.font = 'bold italic 14px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.text, i * sw + sw / 2, h / 2);
  });

  return makeCrispPS1Texture(canvas, 6, 1);
}

export function createNetTexture(): THREE.CanvasTexture {
  const s = 64;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(235,240,242,0.82)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= s; i += 8) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
  }
  return makeCrispPS1Texture(canvas, 9, 4);
}
