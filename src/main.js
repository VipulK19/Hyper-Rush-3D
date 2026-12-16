import * as THREE from 'three';
import { sound } from './audio.js';
import { SKINS, loadSave, writeSave, buildCharacterMesh } from './skins.js';
import { ParticleSystem } from './particles.js';
import { WorldManager, TRACK_WIDTH } from './world.js';

// --- DOM Elements ---
const container = document.getElementById('game-container');
const screenFlash = document.getElementById('screen-flash');
const calloutLayer = document.getElementById('callout-layer');

const hud = document.getElementById('hud');
const hudScore = document.getElementById('hud-score');
const hudDistance = document.getElementById('hud-distance');
const hudBest = document.getElementById('hud-best');
const hudAura = document.getElementById('hud-aura');
const comboPill = document.getElementById('combo-pill');
const comboText = document.getElementById('combo-text');
const comboBarFill = document.getElementById('combo-bar-fill');
const feverLabel = document.getElementById('fever-label');
const feverBarFill = document.getElementById('fever-bar-fill');
const dashIndicator = document.getElementById('dash-indicator');

const menuScreen = document.getElementById('menu-screen');
const menuAuraBank = document.getElementById('menu-aura-bank');
const menuBestScore = document.getElementById('menu-best-score');
const skinNameEl = document.getElementById('skin-name');
const skinStatusEl = document.getElementById('skin-status');
const skinActionBtn = document.getElementById('skin-action-btn');
const btnMenuMute = document.getElementById('btn-menu-mute');

const pauseScreen = document.getElementById('pause-screen');
const howtoScreen = document.getElementById('howto-screen');
const gameoverScreen = document.getElementById('gameover-screen');
const newRecordBadge = document.getElementById('new-record-badge');
const goScore = document.getElementById('go-score');
const goDistance = document.getElementById('go-distance');
const goCombo = document.getElementById('go-combo');
const goAura = document.getElementById('go-aura');

// --- Save State ---
let save = loadSave();
let selectedSkinIdx = Math.max(0, SKINS.findIndex((s) => s.id === save.equipped));

// --- Three.js Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070714);
scene.fog = new THREE.FogExp2(0x070714, 0.0115);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 220);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// Lighting
const ambientLight = new THREE.AmbientLight(0x8899ff, 0.85);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
dirLight.position.set(8, 18, 12);
scene.add(dirLight);

const neonLightL = new THREE.PointLight(0x00f5ff, 2.5, 28);
neonLightL.position.set(-5, 3, 2);
scene.add(neonLightL);

const neonLightR = new THREE.PointLight(0xff2a85, 2.5, 28);
neonLightR.position.set(5, 3, 2);
scene.add(neonLightR);

// Starfield backdrop
const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(450 * 3);
for (let i = 0; i < 450; i++) {
  starPos[i * 3] = (Math.random() - 0.5) * 140;
  starPos[i * 3 + 1] = 6 + Math.random() * 60;
  starPos[i * 3 + 2] = -Math.random() * 180;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const stars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0.75 })
);
scene.add(stars);

const world = new WorldManager(scene);
const particles = new ParticleSystem(scene);

// Player Character
let playerRig = buildCharacterMesh(save.equipped);
scene.add(playerRig.root);

function setPlayerSkin(skinId) {
  scene.remove(playerRig.root);
  playerRig = buildCharacterMesh(skinId);
  scene.add(playerRig.root);
}

// --- Game State ---
let state = 'MENU'; // MENU | PLAYING | PAUSED | GAMEOVER
let score = 0;
let distance = 0;
let runAura = 0;
let combo = 1;
let maxCombo = 1;
let comboTimer = 0;
const COMBO_DURATION = 2.8;

let fever = 0; // 0..100
let overdriveTimer = 0;

let baseSpeed = 24;
let speed = 24;
let boostTimer = 0;

// Player Physics
const player = {
  x: 0,
  y: 0,
  vy: 0,
  vx: 0,
  jumpsLeft: 2,
  slideTimer: 0,
  dashTimer: 0,
  dashCooldown: 0,
  flipAngle: 0,
  squashY: 1,
};

let shakeIntensity = 0;
let menuAngle = 0;

// Input State
const keys = { left: false, right: false };

function spawnCallout(text, color = '#00f5ff') {
  const el = document.createElement('div');
  el.className = 'hype-callout';
  el.textContent = text;
  el.style.color = color;
  el.style.left = `${44 + Math.random() * 12}%`;
  el.style.top = `${26 + Math.random() * 10}%`;
  calloutLayer.appendChild(el);
  setTimeout(() => el.remove(), 920);
}

function flashScreen() {
  screenFlash.classList.add('active');
  setTimeout(() => screenFlash.classList.remove('active'), 120);
}

function addScore(points) {
  score += Math.round(points * combo * (overdriveTimer > 0 ? 2 : 1));
}

function bumpCombo(amount = 1) {
  combo = Math.min(12, combo + amount);
  maxCombo = Math.max(maxCombo, combo);
  comboTimer = COMBO_DURATION;
  if (combo === 5) spawnCallout('W COMBO x5!', '#ff2a85');
  if (combo === 10) spawnCallout('GODLIKE x10!!', '#ffd500');
}

function addFever(amount) {
  if (overdriveTimer > 0) return;
  fever = Math.min(100, fever + amount);
  if (fever >= 100) {
    overdriveTimer = 7.0;
    fever = 100;
    sound.playOverdrive();
    flashScreen();
    shakeIntensity = 0.45;
    spawnCallout('⚡ SIGMA OVERDRIVE!! ⚡', '#a8ff00');
  }
}

// --- Actions ---
function doJump() {
  if (state !== 'PLAYING') return;
  if (player.jumpsLeft > 0) {
    const isDouble = player.jumpsLeft === 1 && player.y > 0.15;
    player.vy = isDouble ? 14.5 : 15.8;
    player.jumpsLeft--;
    player.slideTimer = 0;
    player.squashY = 1.28;
    if (isDouble) {
      player.flipAngle = Math.PI * 2;
    }
    sound.playJump(isDouble);
    particles.emit(new THREE.Vector3(player.x, player.y + 0.2, 0), 10, 0x00f5ff, 6, 0.35, 0.8);
  }
}

function doSlam() {
  if (state !== 'PLAYING') return;
  if (player.y > 0.25) {
    player.vy = -34;
    player.slideTimer = 0.55;
    sound.playSlam();
  } else {
    player.slideTimer = 0.6;
    player.squashY = 0.55;
    sound.playSlam();
  }
}

function doDash() {
  if (state !== 'PLAYING') return;
  if (player.dashCooldown <= 0) {
    player.dashTimer = 0.32;
    player.dashCooldown = 3.0;
    sound.playDash();
    flashScreen();
    shakeIntensity = 0.28;
    particles.emit(new THREE.Vector3(player.x, player.y + 0.6, 0), 18, 0xff2a85, 11, 0.45, 1.1);
    spawnCallout('HYPER DASH!', '#00f5ff');
  }
}

// --- State Transitions ---
function refreshMenuUI() {
  menuAuraBank.textContent = save.aura;
  menuBestScore.textContent = save.bestScore.toLocaleString();

  const skin = SKINS[selectedSkinIdx];
  skinNameEl.textContent = skin.name;
  const isUnlocked = save.unlocked.includes(skin.id);
  const isEquipped = save.equipped === skin.id;

  if (isEquipped) {
    skinStatusEl.textContent = 'EQUIPPED';
    skinStatusEl.className = 'skin-status equipped';
    skinActionBtn.classList.add('hidden');
  } else if (isUnlocked) {
    skinStatusEl.textContent = 'UNLOCKED';
    skinStatusEl.className = 'skin-status unlocked';
    skinActionBtn.textContent = 'EQUIP SKIN';
    skinActionBtn.classList.remove('hidden');
  } else {
    skinStatusEl.textContent = `LOCKED • ${skin.cost} ✦`;
    skinStatusEl.className = 'skin-status locked';
    skinActionBtn.textContent = `UNLOCK (${skin.cost} ✦)`;
    skinActionBtn.classList.remove('hidden');
  }

  btnMenuMute.textContent = sound.muted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON';
}

function startGame() {
  setPlayerSkin(save.equipped);
  world.reset();
  particles.clear();

  score = 0;
  distance = 0;
  runAura = 0;
  combo = 1;
  maxCombo = 1;
  comboTimer = 0;
  fever = 0;
  overdriveTimer = 0;
  baseSpeed = 25;
  speed = 25;
  boostTimer = 0;
  shakeIntensity = 0;

  player.x = 0;
  player.y = 0;
  player.vy = 0;
  player.vx = 0;
  player.jumpsLeft = 2;
  player.slideTimer = 0;
  player.dashTimer = 0;
  player.dashCooldown = 0;
  player.flipAngle = 0;
  player.squashY = 1;

  hudBest.textContent = save.bestScore.toLocaleString();
  menuScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  hud.classList.remove('hidden');

  state = 'PLAYING';
  sound.startMusic();
  spawnCallout('LOCK IN!!', '#00f5ff');
}

function triggerGameOver() {
  state = 'GAMEOVER';
  sound.stopMusic();
  sound.playCrash();
  shakeIntensity = 0.7;
  flashScreen();
  particles.emit(new THREE.Vector3(player.x, player.y + 0.7, 0), 32, 0xff2a85, 13, 0.7, 1.3);

  const isNewRecord = score > save.bestScore;
  if (isNewRecord) {
    save.bestScore = score;
  }
  save.aura += runAura;
  writeSave(save);

  goScore.textContent = score.toLocaleString();
  goDistance.textContent = `${Math.floor(distance)}m`;
  goCombo.textContent = `x${maxCombo}`;
  goAura.textContent = `+${runAura} ✦`;
  newRecordBadge.classList.toggle('hidden', !isNewRecord);

  hud.classList.add('hidden');
  gameoverScreen.classList.remove('hidden');
}

function togglePause() {
  if (state === 'PLAYING') {
    state = 'PAUSED';
    sound.stopMusic();
    pauseScreen.classList.remove('hidden');
  } else if (state === 'PAUSED') {
    state = 'PLAYING';
    sound.startMusic();
    pauseScreen.classList.add('hidden');
  }
}

// --- Event Listeners ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (!howtoScreen.classList.contains('hidden')) {
      howtoScreen.classList.add('hidden');
      return;
    }
    if (state === 'MENU') startGame();
    else if (state === 'GAMEOVER') startGame();
    else if (state === 'PLAYING') doJump();
  }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    if (state === 'PLAYING') doSlam();
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
    if (state === 'PLAYING') doDash();
  }
  if (e.code === 'KeyR' && state === 'GAMEOVER') {
    startGame();
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'PLAYING' || state === 'PAUSED') togglePause();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});

// Touch Swipe Support
let touchStartX = 0;
let touchStartY = 0;
window.addEventListener('touchstart', (e) => {
  if (e.target.closest('button')) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });

window.addEventListener('touchend', (e) => {
  if (state !== 'PLAYING' || e.target.closest('button')) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 28) {
    if (dy < 0) doJump();
    else doSlam();
  }
}, { passive: true });

// Touch Buttons
const bindHold = (id, keyName) => {
  const btn = document.getElementById(id);
  btn.addEventListener('touchstart', (e) => { e.preventDefault(); keys[keyName] = true; });
  btn.addEventListener('touchend', (e) => { e.preventDefault(); keys[keyName] = false; });
  btn.addEventListener('mousedown', () => { keys[keyName] = true; });
  btn.addEventListener('mouseup', () => { keys[keyName] = false; });
};
bindHold('touch-left', 'left');
bindHold('touch-right', 'right');
document.getElementById('touch-jump').addEventListener('click', doJump);
document.getElementById('touch-slam').addEventListener('click', doSlam);
document.getElementById('touch-dash').addEventListener('click', doDash);

// Menu & Modal Buttons
document.getElementById('btn-play').addEventListener('click', startGame);
document.getElementById('btn-restart').addEventListener('click', startGame);
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-pause').addEventListener('click', togglePause);

document.getElementById('btn-howto').addEventListener('click', () => {
  howtoScreen.classList.remove('hidden');
});
document.getElementById('btn-howto-close').addEventListener('click', () => {
  howtoScreen.classList.add('hidden');
});
howtoScreen.addEventListener('click', (e) => {
  if (e.target === howtoScreen) howtoScreen.classList.add('hidden');
});

document.getElementById('btn-quit').addEventListener('click', () => {
  state = 'MENU';
  sound.stopMusic();
  pauseScreen.classList.add('hidden');
  hud.classList.add('hidden');
  menuScreen.classList.remove('hidden');
  refreshMenuUI();
});

document.getElementById('btn-go-menu').addEventListener('click', () => {
  state = 'MENU';
  gameoverScreen.classList.add('hidden');
  menuScreen.classList.remove('hidden');
  refreshMenuUI();
});

const toggleMuteAll = () => {
  const m = sound.toggleMute();
  document.getElementById('btn-mute').textContent = m ? '🔇' : '🔊';
  if (!m && state === 'PLAYING') sound.startMusic();
  refreshMenuUI();
};
document.getElementById('btn-mute').addEventListener('click', toggleMuteAll);
btnMenuMute.addEventListener('click', toggleMuteAll);

document.getElementById('skin-prev').addEventListener('click', () => {
  selectedSkinIdx = (selectedSkinIdx - 1 + SKINS.length) % SKINS.length;
  setPlayerSkin(SKINS[selectedSkinIdx].id);
  refreshMenuUI();
});

document.getElementById('skin-next').addEventListener('click', () => {
  selectedSkinIdx = (selectedSkinIdx + 1) % SKINS.length;
  setPlayerSkin(SKINS[selectedSkinIdx].id);
  refreshMenuUI();
});

skinActionBtn.addEventListener('click', () => {
  const skin = SKINS[selectedSkinIdx];
  if (save.unlocked.includes(skin.id)) {
    save.equipped = skin.id;
    writeSave(save);
    refreshMenuUI();
  } else if (save.aura >= skin.cost) {
    save.aura -= skin.cost;
    save.unlocked.push(skin.id);
    save.equipped = skin.id;
    writeSave(save);
    sound.playOverdrive();
    spawnCallout(`UNLOCKED ${skin.name}!`, '#ffd500');
    refreshMenuUI();
  } else {
    spawnCallout(`NEED ${skin.cost - save.aura} MORE ✦`, '#ff2a85');
  }
});

refreshMenuUI();

// --- Main Loop ---
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state === 'MENU') {
    menuAngle += dt * 0.55;
    world.update(dt, 14, 0);
    playerRig.root.position.set(0, Math.sin(menuAngle * 3) * 0.12, 0);
    playerRig.root.rotation.set(0, Math.sin(menuAngle * 1.2) * 0.35, 0);
    camera.position.set(Math.sin(menuAngle) * 4.8, 3.0, Math.cos(menuAngle) * 4.8 + 1.2);
    camera.lookAt(0, 0.9, -2);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'PAUSED' || state === 'GAMEOVER') {
    particles.update(dt, 0);
    if (shakeIntensity > 0) {
      shakeIntensity = Math.max(0, shakeIntensity - dt * 1.8);
    }
    renderer.render(scene, camera);
    return;
  }

  // --- PLAYING ---
  // Speed progression
  baseSpeed = Math.min(54, 25 + distance * 0.011);
  if (boostTimer > 0) boostTimer -= dt;
  if (overdriveTimer > 0) {
    overdriveTimer -= dt;
    fever = (overdriveTimer / 7.0) * 100;
    if (overdriveTimer <= 0) {
      fever = 0;
    }
  }

  const targetSpeed =
    baseSpeed +
    (boostTimer > 0 ? 14 : 0) +
    (player.dashTimer > 0 ? 22 : 0) +
    (overdriveTimer > 0 ? 10 : 0);
  speed += (targetSpeed - speed) * Math.min(1, dt * 8);

  sound.setIntensity((speed - 25) / 30, overdriveTimer > 0);

  // Distance & passive score
  distance += speed * dt * 0.55;
  score += Math.round(speed * dt * 1.5 * combo);

  // Combo decay
  if (combo > 1) {
    comboTimer -= dt;
    if (comboTimer <= 0) {
      combo = 1;
    }
  }

  // Player Horizontal Steering
  const steerInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const steerSpeed = 16.5;
  player.vx += (steerInput * steerSpeed - player.vx) * Math.min(1, dt * 14);
  player.x += player.vx * dt;
  const maxTrackX = TRACK_WIDTH / 2 - 0.65;
  player.x = Math.max(-maxTrackX, Math.min(maxTrackX, player.x));

  // Player Vertical Physics
  player.vy -= 42 * dt;
  player.y += player.vy * dt;
  if (player.y <= 0) {
    if (player.vy < -18) {
      player.squashY = 0.65;
      particles.emit(new THREE.Vector3(player.x, 0.1, 0), 8, 0x00f5ff, 5, 0.28, 0.7);
    }
    player.y = 0;
    player.vy = 0;
    player.jumpsLeft = 2;
  }

  if (player.slideTimer > 0) player.slideTimer -= dt;
  if (player.dashTimer > 0) player.dashTimer -= dt;
  if (player.dashCooldown > 0) player.dashCooldown -= dt;

  // Squash & stretch recovery
  const targetScaleY = player.slideTimer > 0 && player.y <= 0.1 ? 0.52 : 1;
  player.squashY += (targetScaleY - player.squashY) * Math.min(1, dt * 14);

  if (player.flipAngle > 0) {
    player.flipAngle = Math.max(0, player.flipAngle - dt * 15);
  }

  // Apply to 3D Rig
  playerRig.root.position.set(player.x, player.y, 0);
  playerRig.root.scale.set(1 / Math.sqrt(player.squashY), player.squashY, 1);
  playerRig.root.rotation.z = -player.vx * 0.032;
  playerRig.root.rotation.x = player.flipAngle;

  // Thruster trail particles
  if (Math.random() < (overdriveTimer > 0 ? 0.9 : 0.45)) {
    const trailColor = overdriveTimer > 0
      ? [0x00f5ff, 0xff2a85, 0xa8ff00, 0xffd500][Math.floor(Math.random() * 4)]
      : playerRig.skin.primary;
    particles.emit(new THREE.Vector3(player.x, player.y + 0.35, 0.65), 1, trailColor, 2.5, 0.25, 0.65);
  }

  // Update World & Collisions
  world.update(dt, speed, distance);
  particles.update(dt, speed);

  const playerMinY = player.y;
  const playerMaxY = player.y + (player.slideTimer > 0 && player.y <= 0.15 ? 0.72 : 1.28);
  const invulnerable = player.dashTimer > 0 || overdriveTimer > 0;

  for (let i = world.items.length - 1; i >= 0; i--) {
    const it = world.items[i];

    if (it.kind === 'orb' && !it.collected) {
      // Overdrive Magnet!
      if (overdriveTimer > 0 && it.z > -14 && it.z < 2) {
        it.x += (player.x - it.x) * Math.min(1, dt * 12);
        it.baseY += (player.y + 0.6 - it.baseY) * Math.min(1, dt * 12);
        it.mesh.position.x = it.x;
        it.mesh.position.y = it.baseY;
      }

      const dx = it.x - player.x;
      const dy = it.mesh.position.y - (player.y + 0.65);
      const dz = it.z;
      if (dx * dx + dy * dy + dz * dz < 1.35 * 1.35) {
        it.collected = true;
        scene.remove(it.mesh);
        world.items.splice(i, 1);
        runAura += overdriveTimer > 0 ? 2 : 1;
        addScore(50);
        bumpCombo(1);
        addFever(8);
        sound.playOrb(combo);
        particles.emit(new THREE.Vector3(it.x, it.mesh.position.y, it.z), 7, 0xffd500, 6, 0.32, 0.7);
      }
    } else if (it.kind === 'yeet_pad' && !it.triggered) {
      if (Math.abs(it.z) < 1.2 && Math.abs(it.x - player.x) < it.radius && player.y < 1.1) {
        it.triggered = true;
        player.vy = 23;
        player.jumpsLeft = 1;
        player.flipAngle = Math.PI * 2;
        addScore(200);
        addFever(12);
        sound.playYeetPad();
        spawnCallout('YEET PAD!! 🚀', '#a8ff00');
        particles.emit(new THREE.Vector3(player.x, 0.3, 0), 16, 0xa8ff00, 9, 0.45, 1.0);
      }
    } else if (it.kind === 'speed_ring' && !it.triggered) {
      if (Math.abs(it.z) < 1.1 && Math.abs(it.x - player.x) < 1.5 && Math.abs(player.y + 0.6 - 1.35) < 1.6) {
        it.triggered = true;
        boostTimer = 2.0;
        addScore(250);
        bumpCombo(2);
        addFever(16);
        sound.playDash();
        flashScreen();
        spawnCallout('HYPER RING! ⚡', '#00f5ff');
      }
    } else if (it.kind === 'obstacle' || it.kind === 'sweeper') {
      const hitZ = Math.abs(it.z) < it.halfD + 0.4;
      const hitX = Math.abs(it.x - player.x) < it.halfW + 0.36;
      const hitY = playerMaxY > it.minY && playerMinY < it.maxY;

      if (hitZ && hitX && hitY) {
        if (invulnerable) {
          // SMASH!
          scene.remove(it.mesh);
          world.items.splice(i, 1);
          addScore(300);
          shakeIntensity = 0.25;
          sound.playSmash();
          particles.emit(new THREE.Vector3(it.x, 1.0, it.z), 20, 0xff2a85, 11, 0.5, 1.2);
          spawnCallout('SMASH! +300', '#ffd500');
        } else {
          triggerGameOver();
          return;
        }
      } else if (
        !it.clutched &&
        it.z > 0.2 &&
        it.z < 1.5 &&
        Math.abs(it.x - player.x) < it.halfW + 1.05 &&
        playerMaxY > it.minY &&
        playerMinY < it.maxY
      ) {
        // Near-miss CLUTCH!
        it.clutched = true;
        addScore(150);
        bumpCombo(1);
        addFever(12);
        sound.playClutch();
        spawnCallout('CLUTCH! +150', '#ff2a85');
      }
    }
  }

  // Camera follow + dynamic FOV + Shake
  const targetFov = 68 + Math.min(24, (speed - 25) * 0.75) + (overdriveTimer > 0 ? 8 : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
  camera.updateProjectionMatrix();

  if (shakeIntensity > 0) {
    shakeIntensity = Math.max(0, shakeIntensity - dt * 1.8);
  }
  const sx = (Math.random() - 0.5) * shakeIntensity;
  const sy = (Math.random() - 0.5) * shakeIntensity;

  camera.position.x += (player.x * 0.55 - camera.position.x) * Math.min(1, dt * 8) + sx;
  camera.position.y += (3.6 + player.y * 0.55 - camera.position.y) * Math.min(1, dt * 8) + sy;
  camera.position.z = 6.8;
  camera.lookAt(player.x * 0.4, 1.1 + player.y * 0.45, -10);

  // Update HUD
  hudScore.textContent = score.toLocaleString();
  hudDistance.textContent = `${Math.floor(distance)}m`;
  hudAura.textContent = runAura;

  if (combo > 1) {
    comboPill.classList.remove('hidden');
    comboText.textContent = `x${combo}`;
    comboBarFill.style.width = `${(comboTimer / COMBO_DURATION) * 100}%`;
  } else {
    comboPill.classList.add('hidden');
  }

  feverBarFill.style.width = `${fever}%`;
  if (overdriveTimer > 0) {
    feverLabel.textContent = '⚡ OVERDRIVE ACTIVE ⚡';
    feverLabel.classList.add('overdrive');
  } else {
    feverLabel.textContent = 'OVERDRIVE';
    feverLabel.classList.remove('overdrive');
  }

  if (player.dashCooldown <= 0) {
    dashIndicator.classList.add('ready');
    dashIndicator.innerHTML = '<span>⚡ DASH READY [SHIFT]</span>';
  } else {
    dashIndicator.classList.remove('ready');
    dashIndicator.innerHTML = `<span>DASH ${player.dashCooldown.toFixed(1)}s</span>`;
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
