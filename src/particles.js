import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene, maxParticles = 260) {
    this.scene = scene;
    this.pool = [];
    this.active = [];

    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x00f5ff,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
      });
    }
  }

  emit(pos, count, color, speed = 8, life = 0.45, scale = 1) {
    for (let i = 0; i < count; i++) {
      const p = this.pool.pop();
      if (!p) break;
      p.mesh.position.copy(pos);
      p.mesh.material.color.setHex(color);
      p.mesh.material.opacity = 1;
      p.mesh.scale.setScalar(scale);
      p.mesh.visible = true;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.sin(phi) * Math.cos(theta) * s;
      p.vy = Math.abs(Math.cos(phi)) * s + 1.5;
      p.vz = Math.sin(phi) * Math.sin(theta) * s;
      p.life = life * (0.7 + Math.random() * 0.6);
      p.maxLife = p.life;
      p.scale = scale;
      this.active.push(p);
    }
  }

  update(dt, worldSpeed) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        this.active.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += (p.vz + worldSpeed * 0.35) * dt;
      p.mesh.rotation.x += 6 * dt;
      p.mesh.rotation.y += 6 * dt;

      const t = p.life / p.maxLife;
      p.mesh.material.opacity = t;
      p.mesh.scale.setScalar(p.scale * t);
    }
  }

  clear() {
    while (this.active.length > 0) {
      const p = this.active.pop();
      p.mesh.visible = false;
      this.pool.push(p);
    }
  }
}
