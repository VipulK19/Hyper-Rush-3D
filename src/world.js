import * as THREE from 'three';

export const TRACK_WIDTH = 10.6;
export const LANES = [-3.3, 0, 3.3];

function createGridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0b0c22';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle lane dividers
  ctx.strokeStyle = 'rgba(0, 245, 255, 0.28)';
  ctx.lineWidth = 4;
  [170, 342].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  });

  // Grid lines
  ctx.strokeStyle = 'rgba(157, 78, 221, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 18);
  return tex;
}

export class WorldManager {
  constructor(scene) {
    this.scene = scene;
    this.gridTex = createGridTexture();
    this.items = []; // obstacles, orbs, pads, rings
    this.scenery = [];
    this.nextSpawnZ = -35;
    this.elapsed = 0;

    this._buildTrack();
    this._buildInitialScenery();
  }

  _buildTrack() {
    const roadGeo = new THREE.PlaneGeometry(TRACK_WIDTH, 260);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.gridTex,
      roughness: 0.4,
      metalness: 0.5,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.z = -95;
    road.receiveShadow = true;
    this.scene.add(road);

    // Glowing side rails
    const railGeo = new THREE.BoxGeometry(0.28, 0.4, 260);
    const railMatL = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const railMatR = new THREE.MeshBasicMaterial({ color: 0xff2a85 });

    const railL = new THREE.Mesh(railGeo, railMatL);
    railL.position.set(-TRACK_WIDTH / 2 - 0.14, 0.2, -95);
    const railR = new THREE.Mesh(railGeo, railMatR);
    railR.position.set(TRACK_WIDTH / 2 + 0.14, 0.2, -95);
    this.scene.add(railL, railR);
  }

  _buildInitialScenery() {
    const colors = [0x00f5ff, 0xff2a85, 0x9d4edd, 0xa8ff00];
    for (let i = 0; i < 28; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const h = 8 + Math.random() * 26;
      const w = 2.5 + Math.random() * 4;
      const geo = new THREE.BoxGeometry(w, h, w);
      const color = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: 0x0f1230,
        emissive: color,
        emissiveIntensity: 0.22,
        roughness: 0.5,
      });
      const tower = new THREE.Mesh(geo, mat);
      tower.position.set(
        side * (11 + Math.random() * 18),
        h / 2 - 8,
        -i * 9 + 10
      );
      this.scene.add(tower);
      this.scenery.push(tower);
    }
  }

  reset() {
    for (const item of this.items) {
      this.scene.remove(item.mesh);
    }
    this.items = [];
    this.nextSpawnZ = -35;
    this.elapsed = 0;
  }

  update(dt, speed, distance) {
    this.elapsed += dt;
    this.gridTex.offset.y -= speed * dt * 0.07;

    // Move scenery
    for (const tower of this.scenery) {
      tower.position.z += speed * dt;
      if (tower.position.z > 25) {
        tower.position.z -= 252;
      }
    }

    // Spawn new chunks ahead
    while (this.nextSpawnZ > -155) {
      this._spawnPattern(this.nextSpawnZ, distance);
    }

    // Move & animate items
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.z += speed * dt;
      it.mesh.position.z = it.z;

      if (it.kind === 'orb') {
        it.mesh.rotation.y += 3.5 * dt;
        it.mesh.position.y = it.baseY + Math.sin(this.elapsed * 5 + it.z * 0.2) * 0.16;
      } else if (it.kind === 'sweeper') {
        it.x = Math.sin(this.elapsed * it.freq + it.phase) * 3.3;
        it.mesh.position.x = it.x;
      } else if (it.kind === 'speed_ring') {
        it.mesh.rotation.z += 2.2 * dt;
      }

      if (it.z > 14) {
        this.scene.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }

    // Advance nextSpawnZ with speed so patterns stay well-spaced
    this.nextSpawnZ += speed * dt;
  }

  _spawnPattern(z, distance) {
    const difficulty = Math.min(1, distance / 1800);
    const gap = 22 - difficulty * 4.5 + Math.random() * 5;

    const roll = Math.random();
    if (roll < 0.22) {
      // Yeet Pad + Sky Orb Arc!
      const lane = LANES[Math.floor(Math.random() * 3)];
      this._addYeetPad(lane, z);
      for (let i = 1; i <= 5; i++) {
        const t = i / 6;
        const arcY = 1.2 + Math.sin(t * Math.PI) * 5.2;
        this._addOrb(lane, arcY, z - i * 3.0);
      }
    } else if (roll < 0.42) {
      // Low Laser + Orbs over it
      const lane = LANES[Math.floor(Math.random() * 3)];
      this._addLowLaser(lane, z);
      this._addOrb(lane, 2.3, z);
      // Side lane orbs
      const other = LANES[(LANES.indexOf(lane) + 1) % 3];
      this._addOrb(other, 1.0, z - 2);
      this._addOrb(other, 1.0, z - 5);
    } else if (roll < 0.6) {
      // High Overhead Gate (Slam/Slide under!)
      const lane = LANES[Math.floor(Math.random() * 3)];
      this._addHighGate(lane, z);
      this._addOrb(lane, 0.7, z);
      this._addOrb(lane, 0.7, z - 3);
    } else if (roll < 0.8) {
      // 1 or 2 Pillars + Orb line in open lane
      const openIdx = Math.floor(Math.random() * 3);
      for (let i = 0; i < 3; i++) {
        if (i !== openIdx && (i === (openIdx + 1) % 3 || Math.random() < 0.45 + difficulty * 0.35)) {
          this._addPillar(LANES[i], z);
        }
      }
      for (let k = 0; k < 3; k++) {
        this._addOrb(LANES[openIdx], 1.0, z - k * 2.6);
      }
    } else if (roll < 0.92) {
      // Moving Sweeper!
      this._addSweeper(z);
      this._addOrb(0, 1.0, z - 4);
    } else {
      // Speed Ring!
      const lane = LANES[Math.floor(Math.random() * 3)];
      this._addSpeedRing(lane, z);
      this._addOrb(lane, 1.4, z - 3);
      this._addOrb(lane, 1.4, z - 6);
    }

    this.nextSpawnZ -= gap;
  }

  _addOrb(x, y, z) {
    const geo = new THREE.OctahedronGeometry(0.42, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffd500,
      emissive: 0xffaa00,
      emissiveIntensity: 0.75,
      roughness: 0.15,
      metalness: 0.8,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.items.push({
      kind: 'orb',
      mesh,
      x,
      y,
      baseY: y,
      z,
      radius: 0.9,
      collected: false,
    });
  }

  _addLowLaser(x, z) {
    const group = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.45, 0.45),
      new THREE.MeshStandardMaterial({
        color: 0xff2a85,
        emissive: 0xff2a85,
        emissiveIntensity: 0.9,
      })
    );
    bar.position.y = 0.55;
    group.add(bar);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.items.push({
      kind: 'obstacle',
      subkind: 'low_laser',
      mesh: group,
      x,
      z,
      halfW: 1.35,
      minY: 0,
      maxY: 1.05,
      halfD: 0.45,
      clutched: false,
    });
  }

  _addHighGate(x, z) {
    const group = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 1.6, 0.6),
      new THREE.MeshStandardMaterial({
        color: 0x9d4edd,
        emissive: 0x9d4edd,
        emissiveIntensity: 0.7,
      })
    );
    beam.position.y = 1.95;
    const postL = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 2.7, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x00f5ff })
    );
    postL.position.set(-1.35, 1.35, 0);
    const postR = postL.clone();
    postR.position.x = 1.35;
    group.add(beam, postL, postR);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.items.push({
      kind: 'obstacle',
      subkind: 'high_gate',
      mesh: group,
      x,
      z,
      halfW: 1.35,
      minY: 1.05, // Player must slam/crouch (height < 0.9) to pass under!
      maxY: 3.1,
      halfD: 0.5,
      clutched: false,
    });
  }

  _addPillar(x, z) {
    const h = 3.2;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, h, 1.3),
      new THREE.MeshStandardMaterial({
        color: 0x16193b,
        emissive: 0xff2a85,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      })
    );
    mesh.position.set(x, h / 2, z);
    this.scene.add(mesh);
    this.items.push({
      kind: 'obstacle',
      subkind: 'pillar',
      mesh,
      x,
      z,
      halfW: 1.15,
      minY: 0,
      maxY: h,
      halfD: 0.7,
      clutched: false,
    });
  }

  _addSweeper(z) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.4, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0xff6b00,
        emissive: 0xff4500,
        emissiveIntensity: 0.8,
      })
    );
    mesh.position.set(0, 0.75, z);
    this.scene.add(mesh);
    this.items.push({
      kind: 'sweeper',
      subkind: 'sweeper',
      mesh,
      x: 0,
      z,
      freq: 2.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      halfW: 1.1,
      minY: 0,
      maxY: 1.5,
      halfD: 0.55,
      clutched: false,
    });
  }

  _addYeetPad(x, z) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 0.22, 16),
      new THREE.MeshStandardMaterial({
        color: 0xa8ff00,
        emissive: 0xa8ff00,
        emissiveIntensity: 0.9,
      })
    );
    mesh.position.set(x, 0.12, z);
    this.scene.add(mesh);
    this.items.push({
      kind: 'yeet_pad',
      mesh,
      x,
      z,
      radius: 1.35,
      triggered: false,
    });
  }

  _addSpeedRing(x, z) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.15, 10, 24),
      new THREE.MeshStandardMaterial({
        color: 0x00f5ff,
        emissive: 0x00f5ff,
        emissiveIntensity: 0.95,
      })
    );
    mesh.position.set(x, 1.35, z);
    this.scene.add(mesh);
    this.items.push({
      kind: 'speed_ring',
      mesh,
      x,
      z,
      radius: 1.45,
      triggered: false,
    });
  }
}
