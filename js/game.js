/**
 * game.js — Core gameplay logic for Santa's Delivery Run.
 *
 * Owns the game rules on top of the shared state: obstacle spawning
 * (weighted type selection and wave patterns), keyboard lane control,
 * collision damage, present delivery, the lives/score HUD helpers, the
 * floating score text and the start/end game transitions. Exposes
 * `SantaGame.game` with spawnWave(), onKey(), hitObstacle(), updateLives(),
 * deliverPresents(), showFloatText(), startGame() and endGame().
 */
(function (global) {
  'use strict';
  const SG = global.SantaGame;
  const S = SG.state;
  const { LANES, PLAY_Y, SPAWN_RATIOS, BASE_SPEED } = SG;
  const audio = SG.audio;
  const models = SG.models;

  // Cached DOM references (the scripts load after the markup) and the shared
  // geometry/materials for the three presents spawned per delivery.
  const livesEl = document.getElementById('lives');
  const scoreEl = document.getElementById('score');
  const overlayEl = document.getElementById('overlay');
  const overlayTitleEl = document.querySelector('#overlay h1');
  const finalScoreWrapEl = document.getElementById('finalScoreWrap');
  const finalScoreEl = document.getElementById('finalScore');
  const startBtnEl = document.getElementById('startBtn');

  const _presentGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
  const _presentMats = [0xffd700, 0x2196f3, 0xff5722]
    .map(c => new THREE.MeshPhongMaterial({ color: c }));

  /**
   * Randomly selects an obstacle type. With a HEART_SPAWN_CHANCE roll (only
   * once the player has scored at least HEART_MIN_SCORE points) the heart
   * collectible is chosen; otherwise a type is picked according to the
   * weighted SPAWN_RATIOS table (tower 60%, pigeon 20%, grinchElf 15%,
   * drone 5%).
   */
  function pickObstacle() {
    if (S.score >= SG.HEART_MIN_SCORE && Math.random() < SG.HEART_SPAWN_CHANCE) {
      return 'heart';
    }
    let r = Math.random();
    for (const entry of SPAWN_RATIOS) {
      if (r < entry.chance) return entry.type;
      r -= entry.chance;
    }
    return SPAWN_RATIOS[SPAWN_RATIOS.length - 1].type; // floating-point fallback
  }

  /**
   * Spawns a wave of obstacles. 15% chance: a chimney in a random lane, with a
   * 50% chance of an extra obstacle in a free lane. Otherwise spawns 1–2
   * obstacles in distinct lanes (plus a 25% chance of a chimney in a free lane).
   */
  function spawnWave() {
    const pattern = Math.random();
    const usedLanes = [false, false, false];

    if (pattern < 0.15) {
      const lane = Math.floor(Math.random() * 3);
      usedLanes[lane] = true;
      spawnObject('chimney', lane);
      if (Math.random() < 0.5) {
        const free = [0,1,2].filter(l => l !== lane);
        spawnObject(pickObstacle(), free[Math.floor(Math.random() * free.length)]);
      }
    } else {
      const obstacleCount = pattern < 0.55 ? 1 : 2;
      const lanesCopy = [0, 1, 2].sort(() => Math.random() - 0.5);
      for (let i = 0; i < obstacleCount; i++) {
        usedLanes[lanesCopy[i]] = true;
        spawnObject(pickObstacle(), lanesCopy[i]);
      }
      if (Math.random() < 0.25) {
        const free = [0,1,2].filter(l => !usedLanes[l]);
        if (free.length) spawnObject('chimney', free[0]);
      }
    }
  }

  /**
   * Instantiates the object for the given type (drone/heart/pigeon/
   * grinchElf/tower/chimney), places it in the chosen lane far ahead
   * (z = -110) and registers
   * it in the `obstacles` array for collision tracking. Each obstacle gets a
   * random stable phase offset (`phase`) so its looping animations never snap
   * when other obstacles are added to or removed from the array; the animate
   * loop additionally blends those animations in over the first 25 units of
   * travel so they start smoothly.
   */
  function spawnObject(type, lane) {
    let group;
    switch(type) {
      case 'drone':      group = models.buildDrone(); break;
      case 'heart':      group = models.buildHeart(); break;
      case 'pigeon':     group = models.buildPigeon(); break;
      case 'grinchElf':  group = models.buildGrinchElf(); break;
      case 'tower':      group = models.buildTower(); break;
      case 'chimney':    group = models.buildHouseWithChimney(); break;
    }
    group.position.set(LANES[lane], PLAY_Y, -110);
    S.scene.add(group);
    S.obstacles.push({ group, type, lane, hit: false, delivered: false, baseY: group.position.y, phase: Math.random() * Math.PI * 2 });
  }

  /**
   * Keyboard handler: moves Santa one lane left/right with the arrow keys or
   * A/D. Ignored when the game is not running. Updates `laneIndex`/`targetX`.
   */
  function onKey(e) {
    if (!S.gameRunning) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      S.laneIndex = Math.max(0, S.laneIndex - 1);
      S.targetX = LANES[S.laneIndex];
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      S.laneIndex = Math.min(2, S.laneIndex + 1);
      S.targetX = LANES[S.laneIndex];
    }
  }

  /**
   * Applies damage from a collision: plays Santa's "ouch", skips if currently
   * invincible, decrements lives, grants 1.5s of invincibility, reduces speed
   * (floor of BASE_SPEED) and ends the game when lives reach zero.
   */
  function hitObstacle() {
    if (S.invincibleTime > 0) return;
    audio.playOuch();
    S.lives--;
    updateLives();
    S.invincibleTime = 1.5;
    S.speed = Math.max(BASE_SPEED, S.speed - 4);
    if (S.lives <= 0) endGame();
  }

  /**
   * Refreshes the lives HUD, showing filled hearts (❤️) for remaining lives and
   * empty hearts (🖤) for those lost.
   */
  function updateLives() {
    livesEl.textContent = '❤️'.repeat(Math.max(0, S.lives)) + '🖤'.repeat(2 - Math.max(0, S.lives));
  }

  /**
   * Handles a successful delivery: marks the object delivered, adds 100 points,
   * plays the gift-drop pop, lights the chimney glow, spawns three falling
   * presents that drop down the chimney and shows the floating "+100 🎁" text.
   */
  function deliverPresents(obj) {
    obj.delivered = true;
    S.score += 100;
    audio.playPop(280);
    obj.group.traverse(m => {
      if (m.userData && m.userData.glow) {
        m.material.emissive.setHex(0xff6600);
        m.material.color.setHex(0xffaa44);
      }
    });
    for (let i = 0; i < 3; i++) {
      const present = new THREE.Mesh(_presentGeo, _presentMats[i]);
      present.position.copy(obj.group.position);
      present.position.y += 2.5;
      present.position.x += (Math.random() - 0.5) * 0.4;
      present.position.z += (Math.random() - 0.5) * 0.4;
      present.userData.vel = 0;
      present.userData.targetY = -0.9;
      S.scene.add(present);
      S.fallingPresents.push(present);
    }
    showFloatText("+100 🎁");
  }

  /**
   * Creates a temporary floating DOM label (e.g. "+100 🎁") that rises and
   * fades out, then removes itself after 1.1s.
   */
  function showFloatText(text) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `position:absolute; top:35%; left:50%; transform:translateX(-50%);
      color:#ffd700; font-size:36px; font-weight:bold; text-shadow:0 2px 8px rgba(0,0,0,0.8);
      z-index:15; pointer-events:none; transition: all 1s ease-out; opacity:1;`;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.top = '25%';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 1100);
  }

  /**
   * (Re)starts the game: clears obstacles and falling presents, resets lane,
   * speed, score, lives and invincibility, recenters Santa, jingles the sleigh
   * bells, starts the looping background music, resets the HUD and hides the
   * overlay before enabling gameplay.
   */
  function startGame() {
    for (const o of S.obstacles) S.scene.remove(o.group);
    for (const p of S.fallingPresents) S.scene.remove(p);
    S.obstacles = [];
    S.fallingPresents = [];

    S.laneIndex = 1;
    S.targetX = LANES[1];
    S.speed = BASE_SPEED;
    S.score = 0;
    S.scoreAcc = 0;
    S.lives = 2;
    S.invincibleTime = 0;
    S.distanceSinceSpawn = 0;
    S.santaGroup.position.x = LANES[1];
    S.santaGroup.visible = true;

    audio.playSleighBells();
    audio.playMusic();
    updateLives();
    scoreEl.textContent = '0';
    overlayEl.style.display = 'none';
    S.gameOver = false;
    S.gameRunning = true;
  }

  /**
   * Ends the current run: stops the background music, shows the final score on
   * the overlay, switches the title/button to a "Game Over / Play Again" state
   * and stops the game loop.
   */
  function endGame() {
    S.gameOver = true;
    S.gameRunning = false;
    audio.stopMusic();
    finalScoreWrapEl.style.display = 'block';
    finalScoreEl.style.display = 'block';
    finalScoreEl.textContent = S.score;
    overlayEl.style.display = 'flex';
    overlayTitleEl.textContent = '💥 Game Over!';
    startBtnEl.textContent = '↺ Play Again';
  }

  SG.game = {
    spawnWave, onKey, hitObstacle, updateLives,
    deliverPresents, showFloatText, startGame, endGame
  };
})(window);