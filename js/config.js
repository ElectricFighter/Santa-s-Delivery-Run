/**
 * config.js — Shared constants and global game state for Santa's Delivery Run.
 *
 * Creates the global `SantaGame` namespace that every other game module
 * attaches to, and holds the tunable constants (lane layout, world bounds,
 * building dimensions, obstacle spawn ratios), the shared skyscraper-width
 * helper and the mutable game state object (`SG.state`) that modules share.
 */
(function (global) {
  'use strict';
  const SG = (global.SantaGame = global.SantaGame || {});

  SG.LANES = [-3.2, 0, 3.2];
  SG.PLAY_Y = 0;
  SG.FOG_Y = -5;
  // Half-width of the clear corridor around the lanes (outer lane edge + margin).
  // Background city buildings are kept outside |x| >= PATH_HALF_WIDTH so they
  // never overlap the play paths.
  SG.PATH_HALF_WIDTH = 5;
  // Baseline run speed: the speed a run starts at and the lower bound the
  // speed can never drop below (collisions reduce speed but never under this).
  SG.BASE_SPEED = 18;
  // Upper bound for the ever-increasing run speed so the loop stays playable
  // and collisions can never be tunnelled through.
  SG.MAX_SPEED = 80;
  // Shared ground bottom y for every building in the scene — skyscraper
  // obstacles, houses and background city buildings alike. Bodies never extend
  // below this line, so height randomization only moves the tops.
  SG.BUILDING_BOTTOM_Y = -10;
  // Shared top-height range (world Y) for tower obstacles and background city
  // skyscrapers, so both read as the same skyline. The base stays at
  // BUILDING_BOTTOM_Y; only the top varies within this range.
  SG.SKYSCRAPER_TOP_MIN = 1.0;
  SG.SKYSCRAPER_TOP_MAX = -SG.FOG_Y + 6;
  // Shared width range (world units) for tower obstacles and background city
  // skyscrapers: 65–100% of the path width, so both read as the same skyline.
  SG.skyscraperWidth = function () {
    return (0.65 + Math.random() * 0.35) * 2.7;
  };

  // Heart collectible: a rare pickup that only starts appearing once the
  // player has scored at least HEART_MIN_SCORE points.
  SG.HEART_MIN_SCORE = 10000;
  SG.HEART_SPAWN_CHANCE = 0.01;

  // Obstacle spawn ratios — the share of each obstacle type when pickObstacle()
  // chooses one. These values must add up to 1; edit them here to rebalance the
  // mix.
  SG.SPAWN_RATIOS = [
    { type: 'drone',     chance: 0.05 },
    { type: 'pigeon',    chance: 0.20 },
    { type: 'grinchElf', chance: 0.15 },
    { type: 'tower',     chance: 0.60 },
  ];

  // Mutable game state shared across modules.
  SG.state = {
    scene: null,
    camera: null,
    renderer: null,
    clock: null,
    santaGroup: null,
    sleigh: null,
    reindeer: [],
    obstacles: [],
    cityBuildings: [],
    fallingPresents: [],
    laneDashes: [],
    snowGeo: null,
    laneIndex: 1,
    targetX: SG.LANES[1],
    speed: SG.BASE_SPEED,
    score: 0,
    scoreAcc: 0,
    lives: 2,
    gameRunning: false,
    gameOver: false,
    invincibleTime: 0,
    totalDistance: 0,
    distanceSinceSpawn: 0
  };
})(window);