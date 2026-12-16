import * as THREE from 'three';

export const SKINS = [
  {
    id: 'neon_bot',
    name: 'NEON BOT',
    cost: 0,
    primary: 0x00f5ff,
    secondary: 0xff2a85,
    visor: 0xffffff,
  },
  {
    id: 'cyber_cat',
    name: 'CYBER CAT',
    cost: 40,
    primary: 0xff2a85,
    secondary: 0x00f5ff,
    visor: 0xa8ff00,
  },
  {
    id: 'slime_king',
    name: 'SLIME KING',
    cost: 100,
    primary: 0xa8ff00,
    secondary: 0xffd500,
    visor: 0x111122,
  },
  {
    id: 'alien_dj',
    name: 'ALIEN DJ',
    cost: 200,
    primary: 0x9d4edd,
    secondary: 0x00f5ff,
    visor: 0xffd500,
  },
  {
    id: 'gold_sigma',
    name: 'GOLD SIGMA',
    cost: 400,
    primary: 0xffd500,
    secondary: 0xffffff,
    visor: 0x00f5ff,
  },
];

const SAVE_KEY = 'hyperRush3D_save_v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        bestScore: parsed.bestScore || 0,
        aura: parsed.aura || 0,
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : ['neon_bot'],
        equipped: parsed.equipped || 'neon_bot',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    bestScore: 0,
    aura: 0,
    unlocked: ['neon_bot'],
    equipped: 'neon_bot',
  };
}

export function writeSave(data) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function buildCharacterMesh(skinId) {
  const skin = SKINS.find((s) => s.id === skinId) || SKINS[0];
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.primary,
    emissive: skin.primary,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.65,
    transparent: skin.id === 'slime_king',
    opacity: skin.id === 'slime_king' ? 0.88 : 1.0,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.secondary,
    emissive: skin.secondary,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.8,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    color: skin.visor,
    emissive: skin.visor,
    emissiveIntensity: 0.85,
    roughness: 0.1,
  });

  // Core torso/head cube
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), bodyMat);
  core.position.y = 0.65;
  core.castShadow = true;
  root.add(core);

  // Glowing Visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.14), visorMat);
  visor.position.set(0, 0.72, -0.45);
  root.add(visor);

  // Thruster Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 0.28), accentMat);
  pack.position.set(0, 0.62, 0.5);
  root.add(pack);

  // Hover Skates / Feet
  const leftFoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.55), accentMat);
  leftFoot.position.set(-0.26, 0.1, 0);
  const rightFoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.55), accentMat);
  rightFoot.position.set(0.26, 0.1, 0);
  root.add(leftFoot, rightFoot);

  // Skin-specific flair!
  let flair = null;
  if (skin.id === 'neon_bot') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35), accentMat);
    stem.position.set(0, 1.28, 0);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), visorMat);
    orb.position.set(0, 1.48, 0);
    root.add(stem, orb);
    flair = orb;
  } else if (skin.id === 'cyber_cat') {
    const earGeo = new THREE.ConeGeometry(0.2, 0.38, 4);
    const earL = new THREE.Mesh(earGeo, accentMat);
    earL.position.set(-0.32, 1.28, 0);
    earL.rotation.z = 0.2;
    const earR = new THREE.Mesh(earGeo, accentMat);
    earR.position.set(0.32, 1.28, 0);
    earR.rotation.z = -0.2;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.75), accentMat);
    tail.position.set(0, 0.45, 0.85);
    tail.rotation.x = 0.45;
    root.add(earL, earR, tail);
    flair = tail;
  } else if (skin.id === 'slime_king') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.25, 6), accentMat);
    crown.position.set(0, 1.28, 0);
    root.add(crown);
    flair = crown;
  } else if (skin.id === 'alien_dj') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 8, 20, Math.PI), accentMat);
    band.position.set(0, 0.85, 0);
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), visorMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.56, 0.72, 0);
    const cupR = cupL.clone();
    cupR.position.set(0.56, 0.72, 0);
    root.add(band, cupL, cupR);
    flair = band;
  } else if (skin.id === 'gold_sigma') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 10, 24), visorMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.38, 0);
    root.add(halo);
    flair = halo;
  }

  return { root, core, leftFoot, rightFoot, flair, skin };
}
