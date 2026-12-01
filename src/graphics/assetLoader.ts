import * as THREE from 'three';

export interface FaceAssetMeta {
  id: number;
  url: string;
  skinColor: string;
  hairColor: string;
  hairTexId: number; // 0: black straight, 1: chestnut brown, 2: blonde, 3: dark curly
  regions: string[];
}

// 8 100% fictional painted-realistic PS1 game faces (generated via Nano Banana, closed mouths, zero celebrity likeness)
export const FACE_CATALOG: FaceAssetMeta[] = [
  { id: 0, url: './assets/faces/face_0.jpg', skinColor: '#d9a27a', hairColor: '#1f1a17', hairTexId: 0, regions: ['BR', 'AR', 'ES', 'PT', 'MX', 'CO', 'CL', 'UY', 'PE', 'IT'] },
  { id: 1, url: './assets/faces/face_1.jpg', skinColor: '#e3ad94', hairColor: '#7a5c3e', hairTexId: 2, regions: ['EN', 'SC', 'DE', 'NL', 'DK', 'SE', 'NO', 'BE', 'US', 'CA', 'AU', 'NZ', 'PL', 'AT', 'CH'] },
  { id: 2, url: './assets/faces/face_2.jpg', skinColor: '#5e392c', hairColor: '#181412', hairTexId: 3, regions: ['BR', 'FR', 'EN', 'NG', 'SN', 'CI', 'CM', 'GH', 'ML', 'ZA', 'US', 'NL', 'BE', 'CO', 'JM', 'EC'] },
  { id: 3, url: './assets/faces/face_3.jpg', skinColor: '#d7a26a', hairColor: '#151517', hairTexId: 0, regions: ['JP', 'KR', 'CN', 'TH', 'UZ', 'AU'] },
  { id: 4, url: './assets/faces/face_4.jpg', skinColor: '#c69a77', hairColor: '#241c16', hairTexId: 1, regions: ['IT', 'ES', 'PT', 'AR', 'GR', 'TR', 'FR', 'UY', 'MA', 'DZ', 'EG', 'SA', 'IR'] },
  { id: 5, url: './assets/faces/face_5.jpg', skinColor: '#a6795d', hairColor: '#1a1512', hairTexId: 3, regions: ['BR', 'CO', 'EC', 'VE', 'FR', 'EN', 'NL', 'PT', 'US', 'PA', 'CR', 'MA', 'TN'] },
  { id: 6, url: './assets/faces/face_6.jpg', skinColor: '#d9ae9c', hairColor: '#6b4d34', hairTexId: 1, regions: ['RU', 'UA', 'PL', 'CZ', 'HU', 'HR', 'RS', 'DE', 'EN', 'SC', 'AT', 'CH', 'IT', 'FR'] },
  { id: 7, url: './assets/faces/face_7.jpg', skinColor: '#b7906d', hairColor: '#221a15', hairTexId: 0, regions: ['MX', 'AR', 'CL', 'PY', 'PE', 'BO', 'CO', 'BR', 'ES', 'TR', 'QA', 'IQ', 'AE'] },
];

export const HAIR_TEXTURE_URLS = [
  './assets/hair/hair_0.jpg', // Dark black combed strands
  './assets/hair/hair_1.jpg', // Chestnut brown flowing strands
  './assets/hair/hair_2.jpg', // Golden sandy blonde strands
  './assets/hair/hair_3.jpg', // Dark tight curly hair
];

class AssetStore {
  public faceImages = new Map<number, HTMLImageElement>();
  public faceSkinColors = new Map<number, string>();
  public hairTextures = new Map<number, THREE.Texture>();
  public grassImage: HTMLImageElement | null = null;
  public crowdImage: HTMLImageElement | null = null;
  public loaded = false;

  // Sample exact cheek/jaw/forehead skin RGB directly from each face texture so 3D skin blends seamlessly!
  private sampleFaceSkinColor(img: HTMLImageElement, fallback: string): string {
    try {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (!ctx) return fallback;
      ctx.drawImage(img, 0, 0, 64, 64);
      const data = ctx.getImageData(0, 0, 64, 64).data;
      // Sample left/right outer cheeks + lower forehead/temples (exact seam perimeter)
      const pts: [number, number][] = [
        [10, 30], [12, 36], [14, 42],
        [54, 30], [52, 36], [50, 42],
        [18, 22], [46, 22], [32, 18],
        [20, 50], [44, 50],
      ];
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;
      for (const [px, py] of pts) {
        const idx = (py * 64 + px) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        // Skip very dark background/shadow outlier pixels
        if (r + g + b < 42) continue;
        rSum += r;
        gSum += g;
        bSum += b;
        count++;
      }
      if (count === 0) return fallback;
      const r = Math.round(rSum / count);
      const g = Math.round(gSum / count);
      const b = Math.round(bSum / count);
      const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    } catch {
      return fallback;
    }
  }

  public getMatchedSkinColor(faceId: number, fallback: string): string {
    return this.faceSkinColors.get(faceId) ?? fallback;
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load ${url}`));
      img.src = url;
    });
  }

  public async preloadAll(onProgress?: (pct: number, status: string) => void): Promise<void> {
    if (this.loaded) {
      onProgress?.(100, 'SYSTEM READY');
      return;
    }

    const total = FACE_CATALOG.length + HAIR_TEXTURE_URLS.length + 2;
    let done = 0;

    const bump = (label: string) => {
      done++;
      onProgress?.(Math.round((done / total) * 100), label);
    };

    const tasks: Promise<void>[] = [];

    for (const face of FACE_CATALOG) {
      tasks.push(
        this.loadImage(face.url)
          .then((img) => {
            this.faceImages.set(face.id, img);
            const sampled = this.sampleFaceSkinColor(img, face.skinColor);
            this.faceSkinColors.set(face.id, sampled);
          })
          .catch(() => {})
          .finally(() => bump(`LOADING FACE DATA (${done + 1}/${total})`))
      );
    }

    HAIR_TEXTURE_URLS.forEach((url, idx) => {
      tasks.push(
        this.loadImage(url)
          .then((img) => {
            const tex = new THREE.Texture(img);
            tex.magFilter = THREE.NearestFilter;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.needsUpdate = true;
            this.hairTextures.set(idx, tex);
          })
          .catch(() => {})
          .finally(() => bump(`LOADING HAIR TEXTURES (${done + 1}/${total})`))
      );
    });

    tasks.push(
      this.loadImage('./assets/textures/grass_real.jpg')
        .then((img) => {
          this.grassImage = img;
        })
        .catch(() => {})
        .finally(() => bump('LOADING STADIUM TURF'))
    );

    tasks.push(
      this.loadImage('./assets/textures/crowd_real.jpg')
        .then((img) => {
          this.crowdImage = img;
        })
        .catch(() => {})
        .finally(() => bump('LOADING STADIUM CROWD'))
    );

    await Promise.all(tasks);
    this.loaded = true;
    onProgress?.(100, 'SYSTEM READY');
  }
}

export const assetStore = new AssetStore();

export function pickFaceForCountry(country: string, rng: () => number): FaceAssetMeta {
  const regional = FACE_CATALOG.filter((f) => f.regions.includes(country));
  const pool = regional.length > 0 ? regional : FACE_CATALOG;
  return pool[Math.floor(rng() * pool.length)];
}
