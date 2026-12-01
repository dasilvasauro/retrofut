import * as THREE from 'three';
import { TimeOfDay, WeatherType } from '../data/types';
import { BuiltStadium } from './stadiumBuilder';

export interface EnvironmentRig {
  update: (dt: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

interface LightingPreset {
  sky: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  floodlightsOn: boolean;
}

const TIME_PRESETS: Record<TimeOfDay, LightingPreset> = {
  morning: {
    sky: '#8ecae6',
    fog: '#a8d5e5',
    fogNear: 120,
    fogFar: 290,
    sunColor: '#fff1d0',
    sunIntensity: 1.35,
    sunPos: [55, 42, -40],
    hemiSky: '#c4e4f7',
    hemiGround: '#2f5c2d',
    hemiIntensity: 0.85,
    floodlightsOn: false,
  },
  day: {
    sky: '#56a5eb',
    fog: '#78b8f0',
    fogNear: 140,
    fogFar: 320,
    sunColor: '#ffffff',
    sunIntensity: 1.55,
    sunPos: [25, 85, -35],
    hemiSky: '#b7dcff',
    hemiGround: '#2c5e2c',
    hemiIntensity: 0.9,
    floodlightsOn: false,
  },
  afternoon: {
    sky: '#e59866',
    fog: '#d98a5b',
    fogNear: 115,
    fogFar: 270,
    sunColor: '#ffba6b',
    sunIntensity: 1.45,
    sunPos: [-75, 28, -32],
    hemiSky: '#ffd3a5',
    hemiGround: '#3d3c23',
    hemiIntensity: 0.78,
    floodlightsOn: true,
  },
  dusk: {
    sky: '#2c3e6b',
    fog: '#384673',
    fogNear: 105,
    fogFar: 255,
    sunColor: '#ff8a5b',
    sunIntensity: 0.85,
    sunPos: [-85, 16, -28],
    hemiSky: '#6b7aa1',
    hemiGround: '#1e2c26',
    hemiIntensity: 0.68,
    floodlightsOn: true,
  },
  night: {
    sky: '#081024',
    fog: '#0d1730',
    fogNear: 110,
    fogFar: 265,
    sunColor: '#dbeafe',
    sunIntensity: 1.25,
    sunPos: [30, 68, 45],
    hemiSky: '#4f6d9a',
    hemiGround: '#16281c',
    hemiIntensity: 0.65,
    floodlightsOn: true,
  },
};

export function setupEnvironment(
  scene: THREE.Scene,
  timeOfDay: TimeOfDay,
  weather: WeatherType,
  stadium: BuiltStadium
): EnvironmentRig {
  const preset = TIME_PRESETS[timeOfDay];
  const lights: THREE.Light[] = [];

  // Adjust sky & brightness for clouds / rain
  const skyColor = new THREE.Color(preset.sky);
  const fogColor = new THREE.Color(preset.fog);
  let sunMult = 1.0;

  if (weather === 'cloudy') {
    skyColor.lerp(new THREE.Color('#7a8799'), 0.45);
    fogColor.lerp(new THREE.Color('#7a8799'), 0.45);
    sunMult = 0.78;
  } else if (weather === 'rain') {
    skyColor.lerp(new THREE.Color('#3b4656'), 0.6);
    fogColor.lerp(new THREE.Color('#3b4656'), 0.65);
    sunMult = 0.68;
  }

  scene.background = skyColor;
  scene.fog = new THREE.Fog(
    fogColor,
    weather === 'rain' ? preset.fogNear * 0.68 : preset.fogNear,
    weather === 'rain' ? preset.fogFar * 0.72 : preset.fogFar
  );

  // Main Sun / Stadium directional light
  const sun = new THREE.DirectionalLight(preset.sunColor, preset.sunIntensity * sunMult);
  sun.position.set(...preset.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -65;
  sun.shadow.camera.right = 65;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -50;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 200;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  lights.push(sun);

  const hemi = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiIntensity);
  scene.add(hemi);
  lights.push(hemi);

  // Stadium floodlights at dusk / night / rain
  const floodOn = preset.floodlightsOn || weather === 'rain';
  for (const bulbMat of stadium.floodlightBulbs) {
    bulbMat.color.set(floodOn ? '#fffde7' : '#64748b');
  }
  if (floodOn) {
    const fill1 = new THREE.DirectionalLight('#e0f2fe', timeOfDay === 'night' ? 0.65 : 0.35);
    fill1.position.set(-55, 50, 45);
    scene.add(fill1);
    lights.push(fill1);

    const fill2 = new THREE.DirectionalLight('#fef9c3', timeOfDay === 'night' ? 0.55 : 0.3);
    fill2.position.set(55, 50, -45);
    scene.add(fill2);
    lights.push(fill2);
  }

  // 3D Rain streaks particle system
  let rainMesh: THREE.LineSegments | null = null;
  let rainPositions: Float32Array | null = null;
  const rainCount = 950;

  if (weather === 'rain') {
    rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 70;
      const idx = i * 6;
      rainPositions[idx] = rx;
      rainPositions[idx + 1] = ry;
      rainPositions[idx + 2] = rz;
      rainPositions[idx + 3] = rx - 0.16;
      rainPositions[idx + 4] = ry - 1.1;
      rainPositions[idx + 5] = rz - 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.45,
    });
    rainMesh = new THREE.LineSegments(geo, mat);
    rainMesh.frustumCulled = false;
    scene.add(rainMesh);
  }

  return {
    update: (dt: number, cameraPos: THREE.Vector3) => {
      if (rainMesh && rainPositions) {
        const speed = 34 * dt;
        const cx = cameraPos.x;
        const cz = cameraPos.z;
        for (let i = 0; i < rainCount; i++) {
          const idx = i * 6;
          let x = rainPositions[idx] - speed * 0.12;
          let y = rainPositions[idx + 1] - speed;
          let z = rainPositions[idx + 2] - speed * 0.06;

          if (y < 0 || Math.abs(x - cx) > 48 || Math.abs(z - cz) > 40) {
            x = cx + (Math.random() - 0.5) * 85;
            y = 22 + Math.random() * 14;
            z = cz + (Math.random() - 0.5) * 68;
          }
          rainPositions[idx] = x;
          rainPositions[idx + 1] = y;
          rainPositions[idx + 2] = z;
          rainPositions[idx + 3] = x - 0.16;
          rainPositions[idx + 4] = y - 1.1;
          rainPositions[idx + 5] = z - 0.08;
        }
        (rainMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    },
    dispose: () => {
      for (const l of lights) scene.remove(l);
      if (rainMesh) {
        scene.remove(rainMesh);
        rainMesh.geometry.dispose();
        (rainMesh.material as THREE.Material).dispose();
      }
    },
  };
}
