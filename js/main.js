  /**
   * main.js — Entry point and main render loop for Santa's Delivery Run.
   *
   * Boots the game: creates the Three.js scene, camera and renderer, adds the
   * lighting, ground, fog, moon, stars and snowfall, instantiates the models via
   * `SantaGame.models`, wires up input (keyboard and touch) and the start button,
   * and runs the requestAnimationFrame loop that advances speed/score, animates
   * obstacles, detects collisions/deliveries, recycles world objects and follows
   * the camera.
   */
  (function (global) {
    'use strict';
    const SG = global.SantaGame;
    const S = SG.state;
    const { PLAY_Y, MAX_SPEED, PATH_HALF_WIDTH, FOG_Y } = SG;
    const models = SG.models;
    const game = SG.game;
    const audio = SG.audio;
    let isPaused = false;
    let touchStartX = 0;
    let touchStartY = 0;

    // Cached DOM references (the scripts load after the markup).
    const scoreEl = document.getElementById('score');
    const overlayEl = document.getElementById('overlay');
    const pauseOverlayEl = document.getElementById('pauseOverlay');
    let lastScore = -1;

  /**
   * One-time setup: creates the Three.js scene, camera and renderer, adds
   * lighting, ground, fog layers, moon, stars, the lanes, Santa's sleigh and
   * reindeer, the city skyline and falling snow. Wires up the window resize
   * handler, the keyboard listener and the start-button click listener.
   */
  function init() {
    S.scene = new THREE.Scene();
    S.scene.background = new THREE.Color(0x0a1a3a);
    S.scene.fog = new THREE.Fog(0x0a1a3a, 45, 120);

    S.camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, 0.1, 300);
    S.camera.position.set(0, 4.5, 9);
    S.camera.lookAt(0, 1.0, -10);

    S.renderer = new THREE.WebGLRenderer({ antialias: true });
    S.renderer.setSize(innerWidth, innerHeight);
    S.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    S.renderer.shadowMap.enabled = true;
    document.body.appendChild(S.renderer.domElement);

    S.scene.add(new THREE.AmbientLight(0x334466, 1.2));
    const moonLight = new THREE.DirectionalLight(0xaaccff, 0.9);
    moonLight.position.set(-20, 40, -30);
    moonLight.castShadow = true;
    moonLight.shadow.camera.left = -30; moonLight.shadow.camera.right = 30;
    moonLight.shadow.camera.top = 30;  moonLight.shadow.camera.bottom = -100;
    S.scene.add(moonLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshLambertMaterial({ color: 0x14243f })
    );
    ground.rotation.x = -Math.PI/2;
    ground.position.y = -60;
    S.scene.add(ground);

    const fogLayer = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshBasicMaterial({
        color: 0x8fa8c8, transparent: true, opacity: 0.55,
        depthWrite: false, side: THREE.DoubleSide
      })
    );
    fogLayer.rotation.x = -Math.PI/2;
    fogLayer.position.y = FOG_Y;
    fogLayer.renderOrder = 5;
    S.scene.add(fogLayer);

    const fogLayer2 = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshBasicMaterial({
        color: 0x9fb6d4, transparent: true, opacity: 0.25,
        depthWrite: false, side: THREE.DoubleSide
      })
    );
    fogLayer2.rotation.x = -Math.PI/2;
    fogLayer2.position.y = FOG_Y + 1.2;
    fogLayer2.renderOrder = 6;
    S.scene.add(fogLayer2);

    // fog: false because the moon sits at the fog's far distance (z = -120),
    // where scene fog would otherwise wash it out almost completely.
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
    );
    moon.position.set(-40, 35, -120);
    S.scene.add(moon);

    const moonGlow = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfff8d0, transparent: true, opacity: 0.25,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      })
    );
    moonGlow.position.copy(moon.position);
    S.scene.add(moonGlow);

    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    const moonRay = new THREE.Vector3()
      .subVectors(moon.position, S.camera.position).normalize();
    let starCount = 0;
    while (starCount < 300) {
      const p = new THREE.Vector3(
        (Math.random()-0.5)*250, 20 + Math.random()*60, -50 - Math.random()*150
      );
      const away = new THREE.Vector3().subVectors(p, S.camera.position);
      const along = away.dot(moonRay);
      const perp = away.clone().addScaledVector(moonRay, -along).length();
      if (along < 0 || perp < 12) continue;
      starPos.push(p.x, p.y, p.z);
      starCount++;
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    S.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5 })));

    models.buildLanes();
    models.buildSanta();
    S.scene.add(S.santaGroup);

    for (let i = 0; i < 2; i++) {
      const r = models.buildReindeer();
      r.position.set(i === 0 ? -1.2 : 1.2, 0, -6);
      S.santaGroup.add(r);
      S.reindeer.push(r);
    }

    models.buildCity();

    const count = 1200;
    const snowPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      snowPositions[i*3]   = (Math.random()-0.5) * 120;
      snowPositions[i*3+1] = Math.random() * 55 - 5;
      snowPositions[i*3+2] = -Math.random() * 140 + 10;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    S.snowGeo = snowGeo;
    // Per-flake fall speeds, precomputed once so the animation loop skips the
    // modulo/multiply for every particle on every frame.
    const snowSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) snowSpeeds[i] = 3 + (i % 7) * 0.4;
    S.snowSpeeds = snowSpeeds;
    S.scene.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.25, transparent: true, opacity: 0.8
    })));

    S.clock = new THREE.Clock();
    let lastWidth = innerWidth;
    let lastHeight = innerHeight;
    
    window.addEventListener('resize', () => {
      // Trigger pause if viewport dimensions changed significantly (orientation change, resize)
      const widthChanged = Math.abs(innerWidth - lastWidth) > 100;
      const heightChanged = Math.abs(innerHeight - lastHeight) > 100;
      
      S.camera.aspect = innerWidth/innerHeight;
      S.camera.updateProjectionMatrix();
      S.renderer.setSize(innerWidth, innerHeight);
      
      // Pause the game if running and dimensions changed significantly
      if (S.gameRunning && (widthChanged || heightChanged) && !isPaused) {
        togglePause();
      }
      
      lastWidth = innerWidth;
      lastHeight = innerHeight;
    });
    document.addEventListener('keydown', game.onKey);
    document.addEventListener('keydown', onPauseToggle);
    document.getElementById('startBtn').addEventListener('click', game.startGame);
    document.getElementById('burgerBtn').addEventListener('click', togglePause);
    document.getElementById('resumeBtn').addEventListener('click', togglePause);
    document.getElementById('volumeSlider').addEventListener('input', onVolumeChange);
    
    // Touch controls for mobile devices
    document.addEventListener('touchstart', onTouchStart, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: false });
  }

  /**
   * Records the starting position of a touch gesture for swipe detection.
   */
  function onTouchStart(e) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }

  /**
   * Detects horizontal swipes and converts them to lane changes. A swipe is
   * registered when the horizontal movement exceeds 50px and is greater than
   * the vertical movement (to avoid conflicts with scrolling).
   */
  function onTouchEnd(e) {
    if (!S.gameRunning) return;
    
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaX = touchEndX - touchStartX;
    const deltaY = touchEndY - touchStartY;
    
    // Only register as swipe if horizontal movement dominates and exceeds threshold
    if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
      if (deltaX > 0) {
        // Swipe right
        game.onKey({ key: 'ArrowRight' });
      } else {
        // Swipe left
        game.onKey({ key: 'ArrowLeft' });
      }
    }
  }

  /**
   * Handles Escape key press to toggle the pause menu. Only active while the
   * game is running (not on the start/end overlay).
   */
  function onPauseToggle(e) {
    if (e.key !== 'Escape') return;
    if (!S.gameRunning && !S.gameOver) return;
    if (overlayEl.style.display !== 'none') return;
    togglePause();
  }

  /**
   * Toggles the pause state: pauses the game and music, shows the pause menu,
   * or resumes the game and music and hides the menu.
   */
  function togglePause() {
    isPaused = !isPaused;
    if (isPaused) {
      S.gameRunning = false;
      audio.pauseMusic();
      pauseOverlayEl.style.display = 'flex';
    } else {
      S.gameRunning = true;
      audio.resumeMusic();
      pauseOverlayEl.style.display = 'none';
    }
  }

  /**
   * Handles volume slider changes: maps the slider value (0–100) to a master
   * volume multiplier (0.0–1.0) and applies it globally to all audio.
   */
  function onVolumeChange(e) {
    const sliderValue = parseInt(e.target.value, 10);
    const volumeLevel = sliderValue / 100;
    audio.setVolume(volumeLevel);
  }

  /**
   * Main render loop — runs forever via requestAnimationFrame. Animates the
   * snow, idles Santa when paused, and — while running — advances speed/score
   * (speed is capped at MAX_SPEED) with the music playback rate tracking it,
   * moves the sleigh and reindeer, spawns waves
   * at a speed-scaled interval, updates obstacles with phase-stable idle
   * animations that blend in smoothly at spawn (including per-type behaviour),
   * detects collisions and deliveries with a swept segment test
   * (no tunnelling at any speed/framerate), recycles presents, lane dots and
   * city buildings, and follows the camera. Renders the scene each frame.
   */
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(S.clock.getDelta(), 0.05);
    const t = S.clock.elapsedTime;

    const pos = S.snowGeo.attributes.position.array;
    const snowSpeeds = S.snowSpeeds;
    for (let i = 0, k = 0; i < pos.length; i += 3, k++) {
      pos[i+1] -= dt * snowSpeeds[k];
      if (pos[i+1] < -5) pos[i+1] = 50;
    }
    S.snowGeo.attributes.position.needsUpdate = true;

    if (!S.gameRunning && S.santaGroup) {
      S.santaGroup.position.y = Math.sin(t * 2) * 0.15;
    }

    if (S.gameRunning) {
      S.speed = Math.min(MAX_SPEED, S.speed + dt * 0.25);
      audio.updateMusicRate();
      S.totalDistance += S.speed * dt;

      S.scoreAcc += S.speed * dt * 2;
      while (S.scoreAcc >= 1) {
        S.score += 1;
        S.scoreAcc -= 1;
      }
      if (S.score !== lastScore) {
        lastScore = S.score;
        scoreEl.textContent = S.score;
      }

      S.santaGroup.position.x += (S.targetX - S.santaGroup.position.x) * Math.min(1, dt * 12);
      const tilt = (S.targetX - S.santaGroup.position.x) * 0.12;
      S.santaGroup.rotation.z = -tilt;
      S.santaGroup.position.y = PLAY_Y + Math.sin(t * 8) * 0.08 + 0.05;
      S.santaGroup.rotation.y = (S.santaGroup.position.x - S.targetX) * 0.1;

      S.reindeer.forEach((r, i) => {
        r.position.y = Math.abs(Math.sin(t * 8 + i * 1.3)) * 0.3;
        r.rotation.x = Math.sin(t * 8 + i * 1.3) * 0.1;
      });

      if (S.invincibleTime > 0) {
        S.invincibleTime -= dt;
        S.santaGroup.visible = Math.floor(t * 10) % 2 === 0;
      } else {
        S.santaGroup.visible = true;
      }

      S.distanceSinceSpawn += S.speed * dt;
      // Distance-based gap plus a speed-proportional term so waves always keep
      // a minimum reaction time apart, even at max speed.
      const spawnGap = Math.max(18, 32 - S.totalDistance * 0.01) + S.speed * 0.55;
      if (S.distanceSinceSpawn > spawnGap) {
        S.distanceSinceSpawn = 0;
        game.spawnWave();
      }

      for (let i = S.obstacles.length - 1; i >= 0; i--) {
        const o = S.obstacles[i];
        const prevZ = o.group.position.z;
        o.group.position.z += S.speed * dt;

        // Blend factor for the idle animations: 0 at the spawn plane (z = -110),
        // reaching 1 after 25 units of travel, so animations ramp in smoothly.
        // `o.phase` is stable per obstacle, so the loops never snap when
        // obstacles are added/removed from the array.
        const ramp = Math.min(1, (o.group.position.z + 110) / 25);
        const ud = o.group.userData;
        if (o.type === 'drone') {
          o.group.rotation.y += dt * 0.5;
          o.group.position.y = o.baseY + Math.sin(t * 5 + o.phase) * 0.15 * ramp;
          for (const rotor of ud.rotors) rotor.rotation.y += dt * 30;
          // Smooth sine pulse for the beacon (shared material — every drone
          // computes the same value since the pulse has no per-obstacle phase).
          const pulse = (Math.sin(t * 12) + 1) / 2;
          ud.blinkLight.material.emissive.setRGB(pulse * 0.02, 0.2 + pulse * 0.8, pulse * 0.02);
          // Faint pulsing aura so the collectible reads as special.
          const p = (Math.sin(t * 4 + o.phase) + 1) / 2;
          ud.auraMesh.material.opacity = 0.12 + p * 0.12;
          const s = 1 + p * 0.15;
          ud.auraMesh.scale.set(s, s, s);
        }
        if (o.type === 'heart') {
          o.group.position.y = o.baseY + Math.sin(t * 3 + o.phase) * 0.2 * ramp;
          o.group.rotation.y = Math.sin(t * 2 + o.phase) * 0.5 * ramp;
          // Faint pulsing aura so the collectible reads as special.
          const p = (Math.sin(t * 5 + o.phase) + 1) / 2;
          ud.auraMesh.material.opacity = 0.14 + p * 0.14;
          const s = 1 + p * 0.2;
          ud.auraMesh.scale.set(s, s, s);
        }
        if (o.type === 'pigeon') {
          const bob = Math.sin(t * 9 + o.phase) * ramp;
          o.group.position.y = o.baseY + bob * 0.3;
          o.group.position.x = SG.LANES[o.lane] + Math.sin(t * 4 + o.phase) * 0.4 * ramp;
          o.group.rotation.z = bob * 0.2;
          const wingZ = (0.6 + Math.sin(t * 18 + o.phase) * 0.5) * ramp;
          for (const w of ud.wings) w.rotation.z = w.userData.wingSide * wingZ;
        }
        if (o.type === 'grinchElf') {
          const bob = Math.sin(t * 6 + o.phase) * ramp;
          o.group.position.y = o.baseY + bob * 0.25;
          o.group.position.x = SG.LANES[o.lane] + Math.sin(t * 3.5 + o.phase * 2.3) * 0.5 * ramp;
          o.group.rotation.z = bob * 0.25;
          o.group.rotation.y = Math.sin(t * 2 + o.phase) * 0.3 * ramp;
          const wingY = Math.sin(t * 15 + o.phase) * 0.7 * ramp;
          for (const w of ud.wings) w.rotation.y = w.userData.wingSide * wingY;
        }
        if (o.type === 'tower') {
          // Fade out smoothly and early as the tower approaches the player's z
          // position, so it never blocks the view of the lanes.
          const z = o.group.position.z;
          const fadeStart = -45;   // start fading this far ahead
          const fadeEnd   = -4;    // fully (near-)transparent by this distance
          if (z > fadeStart) {
            const f = Math.min(1, (z - fadeStart) / (fadeEnd - fadeStart)); // 0 far -> 1 close
            const targetOpacity = Math.max(0.05, 1 - f);
            for (const m of o.group.userData.fadeMats) {
              m.opacity = targetOpacity;
            }
          }
        }


        const dz = o.group.position.z;
        // Swept test: the obstacle's movement segment [prevZ, dz] must overlap
        // the player window [-1.4, 1.4]. This cannot be tunnelled through at
        // any speed or framerate (a point sample would be missed when
        // speed * dt exceeds the window width).
        if (prevZ < 1.4 && dz > -1.4 && !o.hit && !o.delivered) {
          const dx = Math.abs(S.santaGroup.position.x - o.group.position.x);
          if (o.type === 'chimney') {
            if (dx < 1.8) game.deliverPresents(o);
          } else if (o.type === 'drone') {
            // Gift drones are collectibles: flying into one collects it.
            if (dx < 1.4) {
              o.delivered = true;
              S.score += 500;
              S.scene.remove(o.group);
              S.obstacles.splice(i, 1);
              // Higher-pitched pop plus a sparkle ping to mark the pickup.
              audio.playPop(520);
              audio.playTone(1500 + Math.random() * 300, 0.18, { type: 'triangle', vol: 0.1, delay: 0.06 });
              game.showFloatText("+500 🎁");
              continue;
            }
          } else if (o.type === 'heart') {
            // Hearts are collectibles: flying into one restores a lost life,
            // or awards bonus points when no life is missing.
            if (dx < 1.4) {
              o.delivered = true;
              S.scene.remove(o.group);
              S.obstacles.splice(i, 1);
              audio.playPop(600);
              audio.playTone(1800 + Math.random() * 200, 0.22, { type: 'triangle', vol: 0.12, delay: 0.05 });
              if (S.lives < 2) {
                S.lives++;
                game.updateLives();
                game.showFloatText("+1 ❤️");
              } else {
                S.score += 1000;
                game.showFloatText("+1000 ❤️");
              }
              continue;
            }
          } else {
            const hitWidth = (o.type === 'tower') ? 1.1 : 1.4;
            if (dx < hitWidth) {
              o.hit = true;
              game.hitObstacle();
            }
          }
        }

        if (dz > 15) {
          S.scene.remove(o.group);
          S.obstacles.splice(i, 1);
        }
      }

      for (let i = S.fallingPresents.length - 1; i >= 0; i--) {
        const p = S.fallingPresents[i];
        p.userData.vel += dt * 14;
        p.position.y -= p.userData.vel * dt;
        p.position.z += S.speed * dt;
        p.rotation.x += dt * 5;
        p.rotation.y += dt * 3;
        if (p.position.y <= p.userData.targetY || p.position.z > 15) {
          S.scene.remove(p);
          S.fallingPresents.splice(i, 1);
        }
      }

      // Lane dots flow backwards to show speed
      for (const d of S.laneDashes) {
        d.position.z += S.speed * dt;
        if (d.position.z > 12) d.position.z -= 130;
      }

      for (const b of S.cityBuildings) {
        b.position.z += S.speed * dt;
        if (b.position.z > 20) {
          b.position.z -= 200;
          // Re-randomise x but keep the building clear of the play paths.
          const side = b.position.x >= 0 ? 1 : -1;
          const minAbsX = PATH_HALF_WIDTH + b.userData.halfW;
          const jittered = Math.abs(b.position.x) + (Math.random() - 0.5) * 3;
          b.position.x = side * Math.max(minAbsX, jittered);
        }
      }

      S.camera.position.x += (S.santaGroup.position.x * 0.4 - S.camera.position.x) * dt * 4;
      S.camera.lookAt(S.santaGroup.position.x * 0.3, -0.5, -12);
    }

    S.renderer.render(S.scene, S.camera);
  }

  init();
  animate();
})(window);