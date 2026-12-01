import * as THREE from 'three';

interface TurfClod {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

// 3D flying grass blades & soil clods kicked up on slide tackles, ragdoll rolls, GK dives & heavy kicks!
export class TurfParticleSystem {
  public readonly group = new THREE.Group();
  private readonly pool: TurfClod[] = [];
  private cursor = 0;

  constructor(count = 72) {
    const grassGeo = new THREE.BoxGeometry(0.08, 0.03, 0.14);
    const dirtGeo = new THREE.BoxGeometry(0.07, 0.06, 0.07);
    const grassMat = new THREE.MeshLambertMaterial({ color: '#3f6a29' });
    const dirtMat = new THREE.MeshLambertMaterial({ color: '#4d3924' });

    for (let i = 0; i < count; i++) {
      const isGrass = i % 3 !== 0;
      const mesh = new THREE.Mesh(isGrass ? grassGeo : dirtGeo, isGrass ? grassMat : dirtMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.7,
      });
    }
  }

  public burst(origin: THREE.Vector3, dir: THREE.Vector3, count = 10, intensity = 1.0): void {
    for (let i = 0; i < count; i++) {
      const c = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.pool.length;

      c.mesh.visible = true;
      c.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        0.06 + Math.random() * 0.1,
        origin.z + (Math.random() - 0.5) * 0.45
      );
      c.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);

      const spreadX = (Math.random() - 0.5) * 3.4;
      const spreadZ = (Math.random() - 0.5) * 3.4;
      c.vel.set(
        dir.x * (1.8 + Math.random() * 2.8) * intensity + spreadX,
        (2.4 + Math.random() * 3.2) * intensity,
        dir.z * (1.8 + Math.random() * 2.8) * intensity + spreadZ
      );
      c.rotVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      c.maxLife = 0.45 + Math.random() * 0.45;
      c.life = c.maxLife;
    }
  }

  public update(dt: number): void {
    for (const c of this.pool) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 13.5 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      if (c.mesh.position.y < 0.03) {
        c.mesh.position.y = 0.03;
        c.vel.y *= -0.25;
        c.vel.x *= 0.6;
        c.vel.z *= 0.6;
      }
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;
    }
  }
}
