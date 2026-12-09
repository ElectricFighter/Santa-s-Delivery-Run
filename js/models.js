/**
 * models.js — All 3D model builders for Santa's Delivery Run.
 *
 * Builds every visual object in the scene with Three.js primitives: the lane
 * guides, Santa's sleigh, the reindeer, the drone and heart collectibles, the
 * pigeon and Grinch-elf obstacles, the tower and chimney-house lane obstacles
 * and the background city skyline. Exposes `SantaGame.models` with
 * buildLanes(), buildSanta(), buildReindeer(), buildDrone(), buildHeart(),
 * buildPigeon(), buildGrinchElf(), buildTower(), buildHouseWithChimney(),
 * buildCityBuilding() and buildCity().
 */
(function (global) {
  'use strict';
  const SG = global.SantaGame;
  const S = SG.state;
  const { LANES, PLAY_Y, PATH_HALF_WIDTH, BUILDING_BOTTOM_Y,
          SKYSCRAPER_TOP_MIN, SKYSCRAPER_TOP_MAX, skyscraperWidth } = SG;

  // ============ SHARED RESOURCE CACHES ============

  // Caches keyed by construction parameters. Every entry is shared by all
  // meshes with those parameters, so identical primitives reuse one GPU
  // buffer instead of allocating a new one per spawn. Nothing in a cached
  // entry is ever mutated per instance; materials the animate loop mutates
  // (drone/heart aura, chimney glow, tower fade materials) are created
  // inline per instance instead of going through the cache.
  const _geoCache = new Map();
  const _matCache = new Map();

  /** Returns a cached BoxGeometry of the given size, creating it on first use. */
  function boxGeo(w, h, d) {
    const key = 'b' + w + '_' + h + '_' + d;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.BoxGeometry(w, h, d); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached SphereGeometry, creating it on first use. */
  function sphereGeo(r, ws, hs) {
    const key = 's' + r + '_' + ws + '_' + hs;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.SphereGeometry(r, ws, hs); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached SphereGeometry with default segment counts. */
  function sphereGeoD(r) {
    const key = 'sd' + r;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.SphereGeometry(r); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached CylinderGeometry, creating it on first use. */
  function cylGeo(rt, rb, h, seg, hs) {
    const key = 'c' + rt + '_' + rb + '_' + h + '_' + seg + '_' + (hs || 1);
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg, hs || 1); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached CylinderGeometry with default segment counts. */
  function cylGeoD(rt, rb, h) {
    const key = 'cd' + rt + '_' + rb + '_' + h;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.CylinderGeometry(rt, rb, h); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached ConeGeometry, creating it on first use. */
  function coneGeo(r, h, seg) {
    const key = 'n' + r + '_' + h + '_' + seg;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.ConeGeometry(r, h, seg); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached TorusGeometry, creating it on first use. */
  function torusGeo(r, tube, rs, ts, arc) {
    const key = 't' + r + '_' + tube + '_' + rs + '_' + ts + '_' + (arc === undefined ? 0 : arc);
    let g = _geoCache.get(key);
    if (!g) {
      g = arc === undefined ? new THREE.TorusGeometry(r, tube, rs, ts)
                            : new THREE.TorusGeometry(r, tube, rs, ts, arc);
      _geoCache.set(key, g);
    }
    return g;
  }

  /** Returns a cached CircleGeometry, creating it on first use. */
  function circleGeo(r, seg) {
    const key = 'o' + r + '_' + seg;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.CircleGeometry(r, seg); _geoCache.set(key, g); }
    return g;
  }

  /** Returns a cached PlaneGeometry, creating it on first use. */
  function planeGeo(w, h) {
    const key = 'p' + w + '_' + h;
    let g = _geoCache.get(key);
    if (!g) { g = new THREE.PlaneGeometry(w, h); _geoCache.set(key, g); }
    return g;
  }

  /**
   * Returns a cached MeshPhongMaterial for the given colour and options,
   * creating it on first use. Only for materials no code mutates per frame;
   * the cache key covers every option so different looks never collide.
   */
  function mat(color, opts) {
    const key = (opts ? JSON.stringify(opts) + '|' : '') + color;
    let m = _matCache.get(key);
    if (!m) {
      m = new THREE.MeshPhongMaterial(Object.assign({ color: color }, opts || {}));
      _matCache.set(key, m);
    }
    return m;
  }

  /** Returns a cached MeshBasicMaterial for the given colour and options. */
  function basicMat(color, opts) {
    const key = 'basic|' + (opts ? JSON.stringify(opts) + '|' : '') + color;
    let m = _matCache.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial(Object.assign({ color: color }, opts || {}));
      _matCache.set(key, m);
    }
    return m;
  }

  /**
   * Builds the three lane guide planes plus the faint glowing dots that flow
   * backwards to convey speed. Each dot is stored in `state.laneDashes` so the
   * animate loop can recycle them as the player moves forward.
   */
  function buildLanes() {
    const laneGeo = planeGeo(2.7, 260);   // full path width
    const laneMat = basicMat(0x99ddff, {
      transparent: true, opacity: 0.16,
      depthWrite: false, side: THREE.DoubleSide
    });
    const dotGeo = circleGeo(0.09, 8);
    const dotMat = basicMat(0xbbffff, {
      transparent: true, opacity: 0.3,
      depthWrite: false, side: THREE.DoubleSide
    });
    for (const x of LANES) {
      const line = new THREE.Mesh(laneGeo, laneMat);
      line.rotation.x = -Math.PI/2;
      line.position.set(x, PLAY_Y - 0.35, -115);
      line.renderOrder = 4;
      S.scene.add(line);

      // Faint glowing dots flowing backwards to convey speed
      for (let i = 0; i < 20; i++) {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.rotation.x = -Math.PI/2;
        dot.position.set(x, PLAY_Y - 0.34, -i * 6.5 + 10);
        dot.renderOrder = 4;
        S.scene.add(dot);
        S.laneDashes.push(dot);
      }
    }
  }

  /**
   * Builds Santa's group: the red sleigh (base, back, front, gold runners and
   * three gift boxes), the Santa figure (body with belt, buckle, buttons and
   * fur trim, head with eyes, nose, beard and mustache, hat, arms with cuffs
   * and gloves) and the harness lines connecting the sleigh to the reindeer
   * positions. Assigns `state.santaGroup` and `state.sleigh`.
   */
  function buildSanta() {
    const santaGroup = new THREE.Group();

    const sleigh = new THREE.Group();
    const sleighMat = mat(0xcc2222);
    const goldMat = mat(0xffd700);

    const base = new THREE.Mesh(boxGeo(1.8, 0.4, 3), sleighMat);
    base.position.y = 0.6; base.castShadow = true;
    sleigh.add(base);

    const back = new THREE.Mesh(boxGeo(1.8, 0.9, 0.3), sleighMat);
    back.position.set(0, 1.1, 1.4);
    sleigh.add(back);

    const front = new THREE.Mesh(boxGeo(1.8, 0.6, 0.3), sleighMat);
    front.position.set(0, 0.95, -1.5);
    sleigh.add(front);

    for (const x of [-0.8, 0.8]) {
      const runner = new THREE.Mesh(boxGeo(0.12, 0.12, 3.4), goldMat);
      runner.position.set(x, 0.2, 0);
      sleigh.add(runner);
    }

    const presentColors = [0x2196f3, 0x4caf50, 0xffc107, 0x9c27b0];
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(boxGeo(0.5, 0.5, 0.5), mat(presentColors[i]));
      p.position.set((i-1)*0.5, 1.05, 0.9);
      sleigh.add(p);
      const ribbon = new THREE.Mesh(boxGeo(0.52, 0.52, 0.1), mat(0xffffff));
      ribbon.position.copy(p.position);
      sleigh.add(ribbon);
    }
    santaGroup.add(sleigh);

    const santa = new THREE.Group();
    const redMat = mat(0xdd1111);
    const whiteMat = mat(0xffffff);
    const skinMat = mat(0xffccaa);
    const blackMat = mat(0x222222);
    const darkRedMat = mat(0xcc0000);

    const body = new THREE.Mesh(cylGeo(0.45, 0.55, 0.9, 48, 8), redMat);
    body.position.y = 1.25; body.castShadow = true;
    santa.add(body);

    const belly = new THREE.Mesh(sphereGeo(0.48, 32, 24), redMat);
    belly.position.set(0, 1.15, -0.12);
    belly.scale.set(1, 0.85, 0.9);
    santa.add(belly);

    const belt = new THREE.Mesh(cylGeo(0.5, 0.5, 0.14, 48), blackMat);
    belt.position.y = 1.02;
    santa.add(belt);

    const buckle = new THREE.Mesh(boxGeo(0.18, 0.14, 0.06), mat(0xffd700));
    buckle.position.set(0, 1.02, -0.5);
    santa.add(buckle);

    for (let i = 0; i < 3; i++) {
      const button = new THREE.Mesh(sphereGeo(0.045, 16, 12), blackMat);
      button.position.set(0, 1.45 - i * 0.18, -0.5);
      santa.add(button);
    }

    const collar = new THREE.Mesh(torusGeo(0.3, 0.09, 16, 32), whiteMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.68;
    santa.add(collar);

    const head = new THREE.Mesh(sphereGeo(0.28, 32, 24), skinMat);
    head.position.y = 1.95;
    santa.add(head);

    const nose = new THREE.Mesh(sphereGeo(0.06, 16, 12), mat(0xff9988));
    nose.position.set(0, 1.93, -0.27);
    santa.add(nose);

    for (const x of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(sphereGeo(0.03, 12, 10), blackMat);
      eye.position.set(x, 2.02, -0.25);
      santa.add(eye);
    }

    const beard = new THREE.Mesh(sphereGeo(0.24, 32, 24), whiteMat);
    beard.position.set(0, 1.8, -0.16);
    beard.scale.set(1, 1.15, 0.9);
    santa.add(beard);

    for (const x of [-0.08, 0.08]) {
      const mustache = new THREE.Mesh(sphereGeo(0.07, 16, 12), whiteMat);
      mustache.position.set(x, 1.88, -0.26);
      mustache.scale.set(1.3, 0.7, 0.7);
      santa.add(mustache);
    }

    const hatBrim = new THREE.Mesh(torusGeo(0.26, 0.06, 16, 32), whiteMat);
    hatBrim.rotation.x = Math.PI / 2;
    hatBrim.position.y = 2.14;
    santa.add(hatBrim);

    const hat = new THREE.Mesh(coneGeo(0.26, 0.5, 32), darkRedMat);
    hat.position.y = 2.36;
    santa.add(hat);

    const hatBall = new THREE.Mesh(sphereGeo(0.09, 24, 18), whiteMat);
    hatBall.position.y = 2.6;
    santa.add(hatBall);

    for (const x of [-0.35, 0.35]) {
      const arm = new THREE.Mesh(cylGeo(0.08, 0.08, 0.6, 24), redMat);
      arm.rotation.x = Math.PI / 2.5;
      arm.position.set(x, 1.45, -0.3);
      santa.add(arm);

      const cuff = new THREE.Mesh(cylGeo(0.1, 0.1, 0.12, 24), whiteMat);
      cuff.rotation.x = Math.PI / 2.5;
      cuff.position.set(x, 1.42, -0.55);
      santa.add(cuff);

      const glove = new THREE.Mesh(sphereGeo(0.1, 20, 16), blackMat);
      glove.position.set(x, 1.39, -0.65);
      santa.add(glove);
    }

    santa.position.z = 0.3;
    santaGroup.add(santa);
    santaGroup.userData.santa = santa;

    const reinMat = new THREE.LineBasicMaterial({ color: 0x553311 });
    for (const x of [-1.2, 1.2]) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x * 0.3, 1.5, -0.5),
        new THREE.Vector3(x, 1.2, -6)
      ]);
      santaGroup.add(new THREE.Line(geo, reinMat));
    }

    S.santaGroup = santaGroup;
    S.sleigh = sleigh;
  }

  /**
   * Builds a single low-poly reindeer (body, head, glowing red nose, antlers
   * and four legs) and returns the group. Two of these are pulled into
   * `state.santaGroup` during init(). The first call builds the model; later
   * calls clone the cached prototype, so every reindeer shares the same
   * geometries and materials.
   */
  let _reindeerProto = null;
  function buildReindeer() {
    if (_reindeerProto) return _reindeerProto.clone();

    const r = new THREE.Group();
    const brown = mat(0x8b5a2b);

    const body = new THREE.Mesh(boxGeo(0.6, 0.6, 1.4), brown);
    body.position.y = 1.0; body.castShadow = true;
    r.add(body);

    const head = new THREE.Mesh(boxGeo(0.35, 0.35, 0.5), brown);
    head.position.set(0, 1.5, -0.8);
    r.add(head);

    const nose = new THREE.Mesh(
      sphereGeoD(0.09),
      mat(0xff2222, { emissive: 0x881111 })
    );
    nose.position.set(0, 1.5, -1.08);
    r.add(nose);

    const antMat = mat(0x5c4a2a);
    for (const x of [-0.15, 0.15]) {
      const a = new THREE.Mesh(cylGeoD(0.03, 0.03, 0.4), antMat);
      a.position.set(x, 1.8, -0.8);
      a.rotation.z = x * 2;
      r.add(a);
    }

    for (const x of [-0.2, 0.2]) for (const z of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(boxGeo(0.12, 0.7, 0.12), brown);
      leg.position.set(x, 0.4, z);
      r.add(leg);
    }
    _reindeerProto = r;
    return r;
  }

  /**
   * Builds a drone collectible: dark body with four rotor arms, spinning rotors
   * (collected in userData.rotors), a blinking green light (userData.blinkLight)
   * and a faint pulsing green aura sphere (userData.auraMesh) marking it as a
   * collectible, plus a blue gift pack with ribbon and bow slung underneath,
   * slightly larger than the drone body. Returns the group positioned at y = 1.4.
   */
  function buildDrone() {
    const d = new THREE.Group();
    const dark = mat(0x333344);
    const rotorMat = mat(0x88aacc, { transparent: true, opacity: 0.6 });
    const lightMat = mat(0x00ff00, { emissive: 0x00aa00 });

    const body = new THREE.Mesh(boxGeo(0.7, 0.25, 0.7), dark);
    body.castShadow = true;
    d.add(body);

    const rotors = [];
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
      const arm = new THREE.Mesh(boxGeo(0.08, 0.08, 0.5), dark);
      arm.position.set(x/1.4, 0, z/1.4);
      arm.rotation.y = Math.atan2(x, z);
      d.add(arm);
      const rotor = new THREE.Mesh(cylGeo(0.3, 0.3, 0.03, 12), rotorMat);
      rotor.position.set(x, 0.12, z);
      rotors.push(rotor);
      d.add(rotor);
    }
    d.userData.rotors = rotors;

    // Gift pack carried underneath, slightly bigger than the drone body, with
    // ribbon bands and a bow on top.
    const giftPack = new THREE.Group();
    const packMat = mat(0x2196f3);
    const ribbonMat = mat(0xff3344);

    const pack = new THREE.Mesh(boxGeo(0.9, 0.9, 0.9), packMat);
    giftPack.add(pack);

    for (const rot of [0, Math.PI / 2]) {
      const bandV = new THREE.Mesh(boxGeo(0.94, 0.94, 0.12), ribbonMat);
      bandV.rotation.y = rot;
      giftPack.add(bandV);
      const bandH = new THREE.Mesh(boxGeo(0.94, 0.12, 0.94), ribbonMat);
      bandH.rotation.y = rot;
      giftPack.add(bandH);
    }

    for (const tilt of [Math.PI / 4, -Math.PI / 4]) {
      const bow = new THREE.Mesh(torusGeo(0.14, 0.05, 8, 12), ribbonMat);
      bow.position.y = 0.5;
      bow.rotation.set(Math.PI / 2, 0, tilt);
      giftPack.add(bow);
    }

    giftPack.position.y = -0.75;
    d.add(giftPack);

    const light = new THREE.Mesh(sphereGeoD(0.08), lightMat);
    light.position.y = 0.2;
    d.add(light);
    d.userData.blinkLight = light;

    // Enlarged and offset downward so the aura encloses the whole drone plus
    // the gift pack it carries. Its material is per instance because the
    // animate loop pulses the opacity with this obstacle's phase.
    const aura = new THREE.Mesh(
      sphereGeo(1.2, 16, 16),
      new THREE.MeshPhongMaterial({
        color: 0x44ff88, emissive: 0x22cc55,
        transparent: true, opacity: 0.18, depthWrite: false,
      })
    );
    aura.position.y = -0.3;
    d.add(aura);
    d.userData.auraMesh = aura;

    d.position.y = 1.4;
    return d;
  }

  /**
   * Builds a heart collectible: a small glossy red extruded heart with a soft
   * emissive glow, enclosed by a faint pulsing pink aura sphere
   * (userData.auraMesh) marking it as a collectible. Returns the group
   * positioned at y = 1.4.
   */
  // The bevelled heart outline is expensive to tessellate, so its geometry is
  // built once and shared by every heart collectible.
  let _heartGeo = null;

  function buildHeart() {
    const h = new THREE.Group();

    if (!_heartGeo) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.3);
      shape.bezierCurveTo(0, 0.45, -0.15, 0.6, -0.3, 0.6);
      shape.bezierCurveTo(-0.55, 0.6, -0.6, 0.4, -0.6, 0.3);
      shape.bezierCurveTo(-0.6, 0.15, -0.45, 0.0, 0, -0.35);
      shape.bezierCurveTo(0.45, 0.0, 0.6, 0.15, 0.6, 0.3);
      shape.bezierCurveTo(0.6, 0.4, 0.55, 0.6, 0.3, 0.6);
      shape.bezierCurveTo(0.15, 0.6, 0, 0.45, 0, 0.3);

      _heartGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3
      });
      _heartGeo.center();
    }
    const heart = new THREE.Mesh(_heartGeo, mat(0xff2255, {
      emissive: 0x66001a, specular: 0xffaacc, shininess: 90
    }));
    heart.scale.setScalar(0.7);
    heart.castShadow = true;
    h.add(heart);

    // Per instance because the animate loop pulses the opacity with this
    // obstacle's phase.
    const aura = new THREE.Mesh(
      sphereGeo(0.8, 16, 16),
      new THREE.MeshPhongMaterial({
        color: 0xff88bb, emissive: 0xcc4477,
        transparent: true, opacity: 0.18, depthWrite: false,
      })
    );
    h.add(aura);
    h.userData.auraMesh = aura;

    h.position.y = 1.4;
    return h;
  }

  /**
   * Builds a highly detailed pigeon obstacle: two-tone plump body with a pale
   * breast, glossy iridescent neck ring, head with orange eyes (pupils and
   * specular glints) ringed in white, a two-part beak with nostrils on a bumpy
   * cere, layered wings (coverts, a dark secondary band and a five-feather
   * primary fan), a five-feather fan tail with dark bands, and scaly legs with
   * splayed three-toed feet. Wing groups are tagged with userData.wingSide so
   * the animate loop can flap them.
   */
  function buildPigeon() {
    const p = new THREE.Group();
    const bodyMat   = mat(0x9aa4b0);
    const breastMat = mat(0xc7cdd6);
    const darkMat   = mat(0x626d7a);
    const neckMat   = mat(0x4a6741, { emissive: 0x16221a, specular: 0x99ffcc, shininess: 80 }); // iridescent green
    const beakMat   = mat(0x33383e);
    const eyeMat    = mat(0xff8c1a, { emissive: 0x663500 }); // orange eyes
    const pupilMat  = mat(0x111111);
    const feetMat   = mat(0xd94f4f);
    const wingMat   = mat(0x6e7885);
    const covertMat = mat(0x828c99);
    const wingTipMat= mat(0x3a424c);
    const ringMat   = mat(0xffffff);
    const glintMat  = mat(0xffffff, { emissive: 0x888888 });
    const cereMat   = mat(0xe8e4d8);

    // Plump two-tone body with a pale breast patch
    const body = new THREE.Mesh(sphereGeo(0.26, 16, 16), bodyMat);
    body.scale.set(1, 0.9, 1.45);
    body.castShadow = true;
    p.add(body);
    const breast = new THREE.Mesh(sphereGeo(0.19, 14, 14), breastMat);
    breast.scale.set(0.85, 0.75, 0.85);
    breast.position.set(0, -0.07, -0.16);
    p.add(breast);

    // Glossy iridescent neck ring
    const neck = new THREE.Mesh(torusGeo(0.13, 0.06, 10, 18), neckMat);
    neck.rotation.x = Math.PI / 2.2;
    neck.position.set(0, 0.14, -0.28);
    p.add(neck);

    // Head
    const head = new THREE.Mesh(sphereGeo(0.15, 14, 14), darkMat);
    head.position.set(0, 0.24, -0.4);
    p.add(head);

    // Eyes on both sides with pupils, glints and white orbital rings
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereGeo(0.038, 10, 10), eyeMat);
      eye.position.set(side * 0.11, 0.28, -0.44);
      p.add(eye);
      const pupil = new THREE.Mesh(sphereGeo(0.017, 8, 8), pupilMat);
      pupil.position.set(side * 0.125, 0.285, -0.465);
      p.add(pupil);
      const glint = new THREE.Mesh(sphereGeo(0.008, 6, 6), glintMat);
      glint.position.set(side * 0.128, 0.298, -0.452);
      p.add(glint);
      const eyeRing = new THREE.Mesh(torusGeo(0.048, 0.012, 6, 12), ringMat);
      eyeRing.position.set(side * 0.115, 0.28, -0.44);
      eyeRing.rotation.y = Math.PI / 2;
      p.add(eyeRing);
    }

    // Two-part beak (upper + lower mandible) on a bumpy cere with nostrils
    const beak = new THREE.Mesh(coneGeo(0.035, 0.14, 8), beakMat);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.22, -0.56);
    p.add(beak);
    const lowerBeak = new THREE.Mesh(coneGeo(0.024, 0.09, 6), beakMat);
    lowerBeak.rotation.x = -Math.PI / 2;
    lowerBeak.position.set(0, 0.2, -0.545);
    p.add(lowerBeak);
    const cere = new THREE.Mesh(boxGeo(0.06, 0.045, 0.05), cereMat);
    cere.position.set(0, 0.26, -0.52);
    p.add(cere);
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(sphereGeo(0.008, 6, 6), pupilMat);
      nostril.position.set(side * 0.018, 0.27, -0.535);
      p.add(nostril);
    }

    // Layered wings: inner wing, covert row, secondary band, primary feather fan
    const wings = [];
    for (const side of [-1, 1]) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.2, 0.12, 0);

      const inner = new THREE.Mesh(boxGeo(0.42, 0.035, 0.4), wingMat);
      inner.position.set(side * 0.21, 0, 0);
      wingGroup.add(inner);

      // Overlapping covert feathers along the leading edge
      for (let c = 0; c < 4; c++) {
        const covert = new THREE.Mesh(boxGeo(0.12, 0.02, 0.1), covertMat);
        covert.position.set(side * (0.08 + c * 0.11), 0.022, -0.15);
        covert.rotation.y = side * 0.12;
        wingGroup.add(covert);
      }

      // Dark secondary feather band
      const secondaries = new THREE.Mesh(boxGeo(0.3, 0.03, 0.13), darkMat);
      secondaries.position.set(side * 0.3, -0.005, 0.13);
      secondaries.rotation.y = side * 0.08;
      wingGroup.add(secondaries);

      // Five dark primary feathers fanned out from the wing tip
      for (let f = 0; f < 5; f++) {
        const feather = new THREE.Mesh(boxGeo(0.24, 0.022, 0.07), wingTipMat);
        feather.position.set(side * (0.46 + f * 0.02), -0.012 - f * 0.004, -0.16 + f * 0.1);
        feather.rotation.y = side * (0.1 + f * 0.09);
        wingGroup.add(feather);
      }

      wingGroup.userData.wingSide = side;
      wings.push(wingGroup);
      p.add(wingGroup);
    }
    p.userData.wings = wings;

    // Fan tail of 5 banded feathers
    for (let f = -2; f <= 2; f++) {
      const tailGroup = new THREE.Group();
      tailGroup.position.set(f * 0.07, 0.05, 0.46);
      tailGroup.rotation.y = f * 0.18;
      const feather = new THREE.Mesh(boxGeo(0.08, 0.022, 0.34), darkMat);
      tailGroup.add(feather);
      const band = new THREE.Mesh(boxGeo(0.082, 0.024, 0.05), wingTipMat);
      band.position.z = 0.12;
      tailGroup.add(band);
      p.add(tailGroup);
    }

    // Scaly legs with splayed three-toed feet
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(cylGeo(0.016, 0.013, 0.13, 6), feetMat);
      leg.position.set(side * 0.08, -0.2, 0.05);
      p.add(leg);
      for (let t = -1; t <= 1; t++) {
        const toe = new THREE.Mesh(boxGeo(0.018, 0.015, 0.09), feetMat);
        toe.position.set(side * 0.08 + t * 0.024, -0.265, -0.01);
        toe.rotation.y = t * 0.3;
        p.add(toe);
        const claw = new THREE.Mesh(coneGeo(0.007, 0.03, 5), pupilMat);
        claw.rotation.x = -Math.PI / 2;
        claw.position.set(side * 0.08 + t * 0.037, -0.265, -0.06);
        p.add(claw);
      }
      const rearToe = new THREE.Mesh(boxGeo(0.018, 0.015, 0.06), feetMat);
      rearToe.position.set(side * 0.08, -0.265, 0.11);
      p.add(rearToe);
    }

    p.position.y = 1.6;
    return p;
  }

  /**
   * Builds the Grinch-elf obstacle: a small shaggy green
   * character with Grinch features (pointy upturned nose with nostrils,
   * angry brows, glowing yellow slit-pupil eyes with glints, a jagged-tooth
   * grin with corner fangs and tongue, cheek fur ruff, fur tufts) dressed
   * as an elf (pointy ears, frilly white collar with jingle bells, candy-
   * cane striped tights, curled elf shoes with gold bells, a droopy elf
   * hat with fur trim and a bell-tipped pom-pom). It has clawed hands and
   * small translucent wings mounted on its back (userData.wingSide tags the
   * wing groups so the animate loop beats them on the y axis, sweeping the
   * wingtips toward the back and back out). The model is authored facing
   * +z, directly at the player.
   */
  function buildGrinchElf() {
    const g = new THREE.Group();
    const green      = mat(0x2e8b3e);
    const darkGreen  = mat(0x1f6b30);
    const bellyMat   = mat(0x9fb87a);
    const hatRed     = mat(0xcc0000);
    const white      = mat(0xffffff);
    const eyeMat     = mat(0xffee00, { emissive: 0x665500 });
    const teethMat   = mat(0xf5f0dc);
    const mouthMat   = mat(0x5c0f0f);
    const tongueMat  = mat(0xc24545);
    const wingMemMat = mat(0x1f6b30, {
      transparent: true, opacity: 0.9, side: THREE.DoubleSide
    });
    const beltMat    = mat(0x222222);
    const buckleMat  = mat(0xffd700, { emissive: 0x665500 });
    const pupilMat   = mat(0x111111);
    const glintMat   = mat(0xffffff, { emissive: 0x888888 });
    const lipMat     = mat(0x8b1a1a);

    // Shaggy torso (layered spheres give a fur silhouette) with a pale belly
    // patch on the player-facing (+z) side
    const torso = new THREE.Mesh(sphereGeo(0.28, 14, 14), green);
    torso.scale.set(1, 1.05, 0.95);
    torso.position.y = -0.02;
    torso.castShadow = true;
    g.add(torso);
    const belly = new THREE.Mesh(sphereGeo(0.2, 12, 12), bellyMat);
    belly.scale.set(0.85, 0.95, 0.55);
    belly.position.set(0, -0.04, 0.15);
    g.add(belly);
    for (let i = 0; i < 8; i++) {
      const fuzz = new THREE.Mesh(sphereGeo(0.065, 6, 6), darkGreen);
      fuzz.position.set(
        Math.sin(i * 2.1) * 0.26,
        Math.cos(i * 1.7) * 0.22,
        -0.1 + Math.cos(i * 2.5) * 0.16
      );
      g.add(fuzz);
    }

    // Belt with a gold buckle on the front
    const belt = new THREE.Mesh(torusGeo(0.27, 0.045, 8, 16), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = -0.1;
    g.add(belt);
    const buckle = new THREE.Mesh(boxGeo(0.1, 0.09, 0.04), buckleMat);
    buckle.position.set(0, -0.1, 0.27);
    g.add(buckle);

    // Big chibi head with a cheek fur ruff
    const head = new THREE.Mesh(sphereGeo(0.3, 16, 16), green);
    head.scale.set(1, 1.02, 0.95);
    head.position.set(0, 0.44, 0.02);
    g.add(head);
    for (const side of [-1, 1]) {
      for (let c = 0; c < 3; c++) {
        const cheek = new THREE.Mesh(coneGeo(0.035, 0.14, 5), darkGreen);
        cheek.position.set(side * 0.26, 0.38 - c * 0.07, -0.04);
        cheek.rotation.z = side * -1.9;
        cheek.rotation.x = -0.3;
        g.add(cheek);
      }
    }

    // Frilly white elf collar ringed with small gold jingle bells
    for (let c = 0; c < 10; c++) {
      const a = (c / 10) * Math.PI * 2;
      const frill = new THREE.Mesh(sphereGeo(0.045, 8, 8), white);
      frill.position.set(Math.cos(a) * 0.25, 0.2, 0.02 + Math.sin(a) * 0.25);
      g.add(frill);
      if (c % 2 === 0) {
        const bell = new THREE.Mesh(sphereGeo(0.02, 8, 8), buckleMat);
        bell.position.set(Math.cos(a) * 0.28, 0.14, 0.02 + Math.sin(a) * 0.28);
        g.add(bell);
      }
    }

    // Long pointy upturned nose (signature Grinch feature) pointing up and
    // toward the player, with nostrils near its tip
    const nose = new THREE.Mesh(coneGeo(0.06, 0.32, 8), green);
    nose.rotation.x = Math.PI / 2.3;
    nose.position.set(0, 0.42, 0.3);
    g.add(nose);
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(sphereGeo(0.012, 6, 6), mouthMat);
      nostril.position.set(side * 0.03, 0.43, 0.42);
      g.add(nostril);
    }

    // Angry slanted eyebrows (outer ends raised) over the eyes
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(boxGeo(0.12, 0.03, 0.03), darkGreen);
      brow.position.set(side * 0.1, 0.55, 0.24);
      brow.rotation.z = side * 0.55;
      g.add(brow);
    }

    // Glowing yellow eyes with slit pupils and specular glints
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(sphereGeo(0.055, 10, 10), eyeMat);
      eye.position.set(side * 0.1, 0.49, 0.26);
      g.add(eye);
      const pupil = new THREE.Mesh(boxGeo(0.015, 0.05, 0.02), pupilMat);
      pupil.position.set(side * 0.1, 0.49, 0.31);
      g.add(pupil);
      const glint = new THREE.Mesh(sphereGeo(0.01, 6, 6), glintMat);
      glint.position.set(side * 0.115, 0.51, 0.305);
      g.add(glint);
    }

    // Wide mischievous grin: lip line, dark mouth interior, tongue and
    // jagged teeth with corner fangs
    const mouth = new THREE.Mesh(
      torusGeo(0.13, 0.032, 8, 14, Math.PI),
      lipMat
    );
    mouth.position.set(0, 0.3, 0.22);
    mouth.rotation.x = Math.PI;
    g.add(mouth);
    const mouthInner = new THREE.Mesh(sphereGeo(0.1, 10, 10), mouthMat);
    mouthInner.scale.set(1.1, 0.55, 0.5);
    mouthInner.position.set(0, 0.29, 0.2);
    g.add(mouthInner);
    const tongue = new THREE.Mesh(sphereGeo(0.045, 8, 8), tongueMat);
    tongue.scale.set(1.2, 0.4, 1);
    tongue.position.set(0, 0.26, 0.24);
    g.add(tongue);
    for (let t = -1; t <= 1; t++) {
      const tooth = new THREE.Mesh(coneGeo(0.022, 0.05, 4), teethMat);
      tooth.position.set(t * 0.065, 0.32, 0.26);
      tooth.rotation.x = Math.PI;
      g.add(tooth);
    }
    // Corner fangs
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(coneGeo(0.018, 0.065, 4), teethMat);
      fang.position.set(side * 0.12, 0.3, 0.24);
      fang.rotation.x = Math.PI;
      fang.rotation.z = side * 0.3;
      g.add(fang);
    }

    // Long pointy elf ears with darker inner cones
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(coneGeo(0.06, 0.32, 6), green);
      ear.position.set(side * 0.32, 0.49, 0.0);
      ear.rotation.z = side * -1.3;
      g.add(ear);
      const earInner = new THREE.Mesh(coneGeo(0.03, 0.18, 6), darkGreen);
      earInner.position.set(side * 0.33, 0.49, 0.02);
      earInner.rotation.z = side * -1.3;
      g.add(earInner);
    }

    // Clawed hands held out in front, ready to pinch
    for (const side of [-1, 1]) {
      const hand = new THREE.Mesh(sphereGeo(0.045, 8, 8), green);
      hand.position.set(side * 0.22, 0.0, 0.2);
      g.add(hand);
      for (let f = 0; f < 3; f++) {
        const claw = new THREE.Mesh(coneGeo(0.012, 0.06, 5), teethMat);
        claw.position.set(side * (0.22 + (f - 1) * 0.02), -0.04, 0.25);
        claw.rotation.x = -Math.PI * 0.85;
        g.add(claw);
      }
    }

    // Small translucent wings mounted on the upper back (-z side). The
    // membranes are flat ellipses in the x-y plane so they stay face-on to
    // the player; userData.wingSide tags each group and the animate loop
    // beats it on the y axis, sweeping the wingtips toward the back and
    // back out.
    const wings = [];
    for (const side of [-1, 1]) {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.12, 0.24, -0.24);

      // Bone stem attaching the wing to the shoulder
      const stem = new THREE.Mesh(cylGeoD(0.018, 0.012, 0.2), darkGreen);
      stem.position.set(side * 0.06, 0.03, 0.02);
      stem.rotation.z = side * -1.2;
      wingGroup.add(stem);

      // Upper lobe: tall translucent ellipse fanned outward from the pivot
      const upper = new THREE.Mesh(circleGeo(0.22, 12), wingMemMat);
      upper.scale.set(0.55, 1, 1);
      upper.position.set(side * 0.16, 0.13, 0);
      upper.rotation.z = side * -0.45;
      wingGroup.add(upper);

      // Lower lobe: smaller ellipse fanned down from the pivot
      const lower = new THREE.Mesh(circleGeo(0.16, 12), wingMemMat);
      lower.scale.set(0.55, 1, 1);
      lower.position.set(side * 0.14, -0.07, 0);
      lower.rotation.z = side * 0.55;
      wingGroup.add(lower);

      wingGroup.userData.wingSide = side;
      wings.push(wingGroup);
      g.add(wingGroup);
    }
    g.userData.wings = wings;

    // Candy-cane striped elf tights and classic curled-up elf shoes with a
    // gold jingle bell at each upturned tip
    for (const side of [-1, 1]) {
      const legX = side * 0.1;
      for (let s = 0; s < 4; s++) {
        const stripe = new THREE.Mesh(
          cylGeo(0.033, 0.031, 0.045, 8),
          s % 2 === 0 ? white : beltMat
        );
        stripe.position.set(legX, -0.31 - s * 0.045, 0);
        g.add(stripe);
      }

      const shoe = new THREE.Mesh(sphereGeo(0.06, 10, 10), hatRed);
      shoe.scale.set(0.9, 0.7, 1.5);
      shoe.position.set(legX, -0.5, 0.05);
      g.add(shoe);

      // Upturned toe curl pointing forward (+z) with a jingle bell on the tip
      const curl = new THREE.Mesh(coneGeo(0.035, 0.14, 8), hatRed);
      curl.position.set(legX, -0.46, 0.16);
      curl.rotation.x = Math.PI / 2.4;
      g.add(curl);
      const shoeBell = new THREE.Mesh(sphereGeo(0.022, 8, 8), buckleMat);
      shoeBell.position.set(legX, -0.44, 0.23);
      g.add(shoeBell);
    }

    // Droopy elf hat: white fur band, red cone flopping to one side and a
    // white pom-pom tipped with a gold bell
    const hatBand = new THREE.Mesh(torusGeo(0.2, 0.05, 8, 14), white);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.set(0, 0.66, 0.0);
    g.add(hatBand);
    const hatCone = new THREE.Mesh(coneGeo(0.17, 0.5, 8), hatRed);
    hatCone.position.set(-0.1, 0.8, -0.1);
    hatCone.rotation.x = -0.8;
    hatCone.rotation.z = 0.45;
    g.add(hatCone);
    const hatBall = new THREE.Mesh(sphereGeo(0.055, 8, 8), white);
    hatBall.position.set(-0.3, 0.74, -0.3);
    g.add(hatBall);
    const hatBell = new THREE.Mesh(sphereGeo(0.022, 8, 8), buckleMat);
    hatBell.position.set(-0.32, 0.7, -0.36);
    g.add(hatBell);

    g.position.y = 1.5;
    return g;
  }

  // ============ BUILDING VARIATION ============

  // Shared wall palettes so path buildings and background city buildings read
  // as the same skyline while still varying per spawn.
  const TOWER_WALL_COLORS  = [0x556677, 0x6d4c33, 0x7a8a99, 0x8b6f52, 0x4a5a6a, 0x5d6d7e, 0x7d6b5d];
  const HOUSE_WALL_COLORS  = [0x8b5a3c, 0xa0522d, 0x7d6b5d, 0x6b7c8a, 0x9c8a70, 0x964b35, 0x5f7482];
  const CITY_WALL_COLORS   = [0x8b5a3c, 0x7d6b5d, 0x6b7c8a, 0x9c8a70, 0x556677, 0x4a5a6a, 0x5d6d7e];
  // Roof colours: snow-white plus festive red, evergreen and wood-brown.
  const ROOF_COLORS = [0xeef4fb, 0xb03a2e, 0x2d6a4f, 0x6d4c33];
  // Brick tones for chimneys.
  const BRICK_COLORS = [0xa04030, 0x8b4a3a, 0x93402f];
  // Lit-window styles (colour + matching emissive glow).
  const WINDOW_STYLES = [
    { color: 0xffdd66, emissive: 0x998822 },
    { color: 0xffcc55, emissive: 0x886622 },
    { color: 0xaaddff, emissive: 0x336699 },
    { color: 0xffb366, emissive: 0x995522 }
  ];

  /**
   * Picks a random entry from the given array.
   */
  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /**
   * Creates a lit window material with a random style from WINDOW_STYLES.
   * When `transparent` is true the material starts fully opaque and is marked
   * transparent so tower obstacles can fade it out as the player approaches;
   * those materials are owned by their obstacle and never shared. Background
   * windows are never mutated, so they use cached shared materials instead.
   */
  function windowMaterial(transparent) {
    const s = pick(WINDOW_STYLES);
    if (transparent) {
      return new THREE.MeshPhongMaterial({
        color: s.color, emissive: s.emissive,
        transparent: true, opacity: 1
      });
    }
    return mat(s.color, { emissive: s.emissive, transparent: false, opacity: 1 });
  }

  /**
   * Evenly spaces `count` window x-positions across a facade of the given
   * width, alternating the sign order so the layout differs per building.
   */
  function windowPositions(count, span) {
    if (count === 1) return [0];
    const pos = [];
    for (let i = 0; i < count; i++) pos.push((-0.5 + i / (count - 1)) * span);
    if (Math.random() < 0.5) pos.reverse();
    return pos;
  }

  /**
   * Adds random rooftop features to a box building: a thin antenna with a
   * red beacon light, a rooftop utility box, and/or a coloured band wrapped
   * around the top. Each feature is rolled independently, so a building can
   * end up with none, one, two or all three. Every created material is pushed
   * into `collect` so callers can fade them out (tower obstacles pass their
   * fadeMats array and own their materials). Passing `null` means the caller
   * never touches the materials (background buildings discard the array), so
   * cached shared materials are used instead.
   */
  function addRooftopFeatures(group, w, d, topY, collect) {
    const capTop = topY + 0.15;
    const featureMat = (color, opts) => collect === null
      ? mat(color, opts)
      : new THREE.MeshPhongMaterial(Object.assign({ color: color }, opts));

    if (Math.random() < 0.4) {
      const mastH = 0.9 + Math.random() * 1.2;
      const mastMat = featureMat(0x445566, { transparent: true, opacity: 1 });
      const mast = new THREE.Mesh(cylGeo(0.03, 0.05, mastH, 6), mastMat);
      mast.position.set((Math.random() - 0.5) * w * 0.4, capTop + mastH / 2, (Math.random() - 0.5) * d * 0.4);
      group.add(mast);
      if (collect) collect.push(mastMat);

      const beaconMat = featureMat(0xff4444, { emissive: 0x992222, transparent: true, opacity: 1 });
      const beacon = new THREE.Mesh(sphereGeo(0.07, 8, 8), beaconMat);
      beacon.position.set(mast.position.x, capTop + mastH + 0.05, mast.position.z);
      group.add(beacon);
      if (collect) collect.push(beaconMat);
    }

    if (Math.random() < 0.35) {
      const unitMat = featureMat(0x3a4a5a, { transparent: true, opacity: 1 });
      const unit = new THREE.Mesh(boxGeo(w * 0.3, 0.3, d * 0.3), unitMat);
      unit.position.set((Math.random() - 0.5) * w * 0.4, capTop + 0.15, (Math.random() - 0.5) * d * 0.4);
      group.add(unit);
      if (collect) collect.push(unitMat);
    }

    if (Math.random() < 0.3) {
      const bandColor = pick([0xb03a2e, 0x2d6a4f, 0xffd700, 0xcc2222]);
      const bandMat = featureMat(bandColor, { transparent: true, opacity: 1 });
      const band = new THREE.Mesh(boxGeo(w + 0.08, 0.35, d + 0.08), bandMat);
      band.position.y = topY - 1.6;
      group.add(band);
      if (collect) collect.push(bandMat);
    }
  }

  /**
   * Builds a skyscraper obstacle centered on its lane. Its base is fixed at
   * BUILDING_BOTTOM_Y (the same bottom line the houses stand on) and its top
   * uses the shared SKYSCRAPER_TOP_MIN/MAX range (the same as background city
   * skyscrapers), so the per-spawn height randomization only moves the top.
   * The width uses the shared skyscraperWidth() range (65–100% of the path
   * width). Each spawn varies its wall colour, lit-window colour/layout and
   * rooftop features (antenna, utility box, coloured band) via
   * addRooftopFeatures(). It fades out as the player approaches so it never
   * blocks the view of the lanes. All materials that should fade are collected
   * in `b.userData.fadeMats`.
   */
  function buildTower() {
    const b = new THREE.Group();
    const width = skyscraperWidth();
    const topY  = SKYSCRAPER_TOP_MIN + Math.random() * (SKYSCRAPER_TOP_MAX - SKYSCRAPER_TOP_MIN);
    const height = topY - BUILDING_BOTTOM_Y;            // fixed base; only the top varies

    const fadeMats = [];

    const bld = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, width),
      new THREE.MeshPhongMaterial({
        color: pick(TOWER_WALL_COLORS),
        transparent: true, opacity: 1
      })
    );
    bld.position.y = (topY + BUILDING_BOTTOM_Y) / 2;    // centered between the fixed base and the top
    b.add(bld);
    fadeMats.push(bld.material);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.15, width),
      new THREE.MeshPhongMaterial({ color: 0xeef4fb, transparent: true, opacity: 1 })
    );
    cap.position.y = topY + 0.08;
    b.add(cap);
    fadeMats.push(cap.material);

    const winMat = windowMaterial(true);
    // Taller tops get more rows of lit windows, so the height difference is
    // visible even at a distance. Rows are keyed to how far above the shared
    // SKYSCRAPER_TOP_MIN the top sits, because the base depth is fixed. The
    // column count and facade spread vary per spawn.
    const winRows = 2 + Math.round((topY - SKYSCRAPER_TOP_MIN) / 0.9);
    const winCols = Math.random() < 0.5 ? 2 : 3;
    for (let f = 0; f < winRows; f++) {
      for (const x of windowPositions(winCols, width * 0.35)) {
        const win = new THREE.Mesh(boxGeo(0.38, 0.5, 0.04), winMat);
        win.position.set(x, topY - 0.78 - f * 1.1, width / 2 + 0.01);
        b.add(win);
      }
    }
    fadeMats.push(winMat);

    addRooftopFeatures(b, width, width, topY, fadeMats);

    b.userData.fadeMats = fadeMats;
    return b;
  }

  /**
   * Builds a house with a brick chimney — the present-delivery target. Its
   * base is fixed at BUILDING_BOTTOM_Y (the shared bottom line for lane
   * obstacles); only its footprint (w/d) varies per spawn, never its bottom.
   * Each spawn varies its wall, roof and brick colours, its front-door colour
   * and the number and layout of its lit front windows. The chimney stays
   * centered so deliveries always drop down it; its top carries a `glow` mesh
   * (userData.glow) that lights up when presents are delivered to it.
   */
  function buildHouseWithChimney() {
    const h = new THREE.Group();

    const wall = mat(pick(HOUSE_WALL_COLORS));

    const w = 3 + Math.random();
    const d = 3 + Math.random();
    // Body top is fixed at -5 (the roof/chimney line); the bottom reaches the
    // shared BUILDING_BOTTOM_Y, so lowering that constant deepens the body.
    const bodyH = -5 - BUILDING_BOTTOM_Y;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), wall);
    body.position.y = BUILDING_BOTTOM_Y + bodyH / 2;   // fixed base; body spans bottom … bottom + bodyH
    h.add(body);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2, 4),
      mat(pick(ROOF_COLORS))
    );
    roof.rotation.y = Math.PI / 4;
    // Cone geometry is centered on its origin, so the center sits at
    // body top (-5) + half the cone height to keep the base flush.
    roof.position.y = -4;
    h.add(roof);

    const brick = mat(pick(BRICK_COLORS));
    const chimney = new THREE.Mesh(boxGeo(0.6, 2.4, 0.6), brick);
    chimney.position.set(0, -2.2, 0);
    chimney.castShadow = true;
    h.add(chimney);

    const rim = new THREE.Mesh(boxGeo(0.8, 0.15, 0.8), brick);
    rim.position.set(0, -1.05, 0);
    h.add(rim);

    // The glow material is per instance: deliveries change its emissive and
    // color per house.
    const glow = new THREE.Mesh(
      boxGeo(0.45, 0.1, 0.45),
      new THREE.MeshPhongMaterial({ color: 0x331100, emissive: 0x000000 })
    );
    glow.position.set(0, -0.98, 0);
    glow.userData.glow = true;
    h.add(glow);

    // Front door on the player-facing (+z) wall, below the window line.
    const door = new THREE.Mesh(
      boxGeo(0.7, 1.2, 0.05),
      mat(pick([0x4a2c1a, 0x2f4a3a, 0x5c2020, 0x3a3a4a]))
    );
    door.position.set(0, -6.6, d / 2 + 0.03);
    h.add(door);

    // Lit front windows above the door line; the count and spread vary.
    const winMat = windowMaterial(false);
    const winCount = 1 + Math.floor(Math.random() * 3);
    for (const x of windowPositions(winCount, w * 0.45)) {
      const win = new THREE.Mesh(boxGeo(0.5, 0.6, 0.05), winMat);
      win.position.set(x, -5.6, d / 2 + 0.03);
      h.add(win);
    }

    return h;
  }

  /**
   * Builds a background city building. 30% chance of a tall skyscraper with a
   * lit cap and windows, otherwise a shorter house-shaped block with a roof.
   * Both variants stand on the shared BUILDING_BOTTOM_Y ground line; the
   * skyscraper tops are randomised within the shared SKYSCRAPER_TOP_MIN/MAX
   * range and its footprint uses the shared skyscraperWidth() range, matching
   * the tower obstacles. Each spawn varies its wall/roof colours, its
   * lit-window colour/layout and (for skyscrapers) its rooftop features, and
   * the short houses carry lit front windows too.
   */
  function buildCityBuilding() {
    const g = new THREE.Group();
    const tall = Math.random() < 0.3;
    // Tall skyscrapers share the tower obstacles' width range; the shorter
    // house-shaped blocks keep their own random footprint.
    let w, d;
    if (tall) {
      w = d = skyscraperWidth();
    } else {
      w = 3 + Math.random() * 3;
      d = 3 + Math.random() * 3;
    }
    // Footprint half-widths, used by buildCity/recycling to keep buildings clear
    // of the play paths.
    g.userData.halfW = w / 2;
    g.userData.halfD = d / 2;

    if (tall) {
      const topY = SKYSCRAPER_TOP_MIN + Math.random() * (SKYSCRAPER_TOP_MAX - SKYSCRAPER_TOP_MIN);
      const height = topY - BUILDING_BOTTOM_Y;          // shared fixed bottom
      const bld = new THREE.Mesh(
        new THREE.BoxGeometry(w, height, d),
        mat(pick(TOWER_WALL_COLORS))
      );
      bld.position.y = topY - height / 2;
      g.add(bld);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.15, 0.15, d + 0.15),
        mat(0xeef4fb)
      );
      cap.position.y = topY + 0.07;
      g.add(cap);
      const winMat = windowMaterial(false);
      const winRows = Math.random() < 0.5 ? 2 : 3;
      const winCols = Math.random() < 0.5 ? 2 : 3;
      for (let f = 0; f < winRows; f++)
        for (const x of windowPositions(winCols, w * 0.4)) {
          const win = new THREE.Mesh(boxGeo(0.5, 0.6, 0.05), winMat);
          win.position.set(x, topY - 1 - f * 1.2, d / 2 + 0.03);
          g.add(win);
        }
      // Skyscrapers get rooftop features; there is no fading here, so the
      // materials come straight from the shared cache.
      addRooftopFeatures(g, w, d, topY, null);
    } else {
      // Wall top is fixed at -4 (the roof line); the bottom reaches the shared
      // BUILDING_BOTTOM_Y like every other building.
      const wallH = -4 - BUILDING_BOTTOM_Y;
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(w, wallH, d),
        mat(pick(CITY_WALL_COLORS))
      );
      wall.position.y = (BUILDING_BOTTOM_Y - 4) / 2;
      g.add(wall);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2, 4),
        mat(pick(ROOF_COLORS))
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.y = -3;
      g.add(roof);
      // A few lit windows on the player-facing (+z) wall near the roof line,
      // count and spread varying per building.
      const winMat = windowMaterial(false);
      const winCount = 1 + Math.floor(Math.random() * 3);
      for (const x of windowPositions(winCount, w * 0.35)) {
        const win = new THREE.Mesh(boxGeo(0.5, 0.6, 0.05), winMat);
        win.position.set(x, -4.8, d / 2 + 0.03);
        g.add(win);
      }
    }
    return g;
  }

  /**
   * Populates the city skyline by scattering city buildings in a grid behind
   * the play area. Each building is pushed outward until its footprint clears
   * the play paths (|x| >= PATH_HALF_WIDTH), so no background building ever
   * encroaches on the lanes. Buildings are stored in `state.cityBuildings` so
   * the animate loop can recycle them.
   */
  function buildCity() {
    for (let z = 10; z > -180; z -= 9) {
      for (let x = -65; x <= 65; x += 9) {
        const b = buildCityBuilding();
        const bx = x + (Math.random() - 0.5) * 4;
        const minAbsX = PATH_HALF_WIDTH + b.userData.halfW;
        // Push the building outward (away from the centre) until it clears the path.
        const side = bx >= 0 ? 1 : -1;
        const placedX = side * Math.max(Math.abs(bx), minAbsX);
        b.position.set(
          placedX,
          0,
          z + (Math.random() - 0.5) * 5
        );
        S.scene.add(b);
        S.cityBuildings.push(b);
      }
    }
  }

  SG.models = {
    buildLanes, buildSanta, buildReindeer, buildDrone, buildHeart,
    buildPigeon, buildGrinchElf, buildTower, buildHouseWithChimney,
    buildCityBuilding, buildCity
  };
})(window);