/**
 * audio.js — Web Audio API sound effects and looping background music for
 * Santa's Delivery Run.
 *
 * Sound effects are synthesised with the Web Audio API, so no audio files are
 * needed. Background music is a looping HTML5 Audio element loaded from
 * `assets/audio/`, played at 30% volume. The audio context is created lazily
 * on the first user gesture (the start button click) to satisfy browser
 * autoplay policies. Exposes `SantaGame.audio` with playSleighBells(),
 * playPop(base), playOuch(), playMusic(), stopMusic(), pauseMusic(),
 * resumeMusic(), setVolume(level) and updateMusicRate().
 */
(function (global) {
  'use strict';
  const SG = global.SantaGame;
  const S = SG.state;
  let audioCtx = null;
  let masterGain = null;
  let music = null;
  // Developer-chosen maximum volume for the music track (30%). The pause menu
  // slider scales this value, so the music never exceeds this ceiling.
  const MUSIC_MAX_VOLUME = 0.3;
  // Current master volume multiplier (0–1) set by the pause menu slider.
  let masterVolume = 1.0;
  // Game speed at which the background music plays at its normal 1x rate:
  // the shared baseline speed both the game and the music ramp from.
  const MUSIC_BASE_SPEED = SG.BASE_SPEED;
  // Music playback rate (as a multiple of the normal rate) reached when the
  // game hits its top speed, so the ramp stays gentle and bounded.
  const MUSIC_MAX_RATE = 1.8;

  /**
   * Returns the shared AudioContext and master gain node, creating them on
   * first use and resuming the context if the browser has suspended it.
   */
  function getAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = masterVolume;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  /**
   * Plays one enveloped tone: an oscillator at `freq` Hz — optionally sliding
   * to `slideTo` over its duration — through a gain node that ramps from `vol`
   * down to silence across `dur` seconds. `delay` offsets it from now.
   */
  function playTone(freq, dur, opts = {}) {
    const { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = opts;
    const ctx = getAudioCtx();
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /**
   * Plays Santa's sleigh bells: a scatter of short, slightly detuned high
   * triangle pings with randomised timings, mimicking jingling sleigh bells.
   */
  function playSleighBells() {
    for (let i = 0; i < 9; i++) {
      playTone(1700 + Math.random() * 1500, 0.1 + Math.random() * 0.12, {
        type: 'triangle', vol: 0.07, delay: Math.random() * 0.55
      });
    }
  }

  /**
   * Plays a "pop": a fast upward pitch slide with a quick decay. `base` sets
   * the pitch region so gift drops and drone pickups sound related but
   * distinct; every call also gets a small random pitch variation.
   */
  function playPop(base) {
    const f = base + Math.random() * 80;
    playTone(f, 0.13, { type: 'sine', vol: 0.28, slideTo: f * 2.4 });
  }

  /**
   * Plays Santa's "ouch" after a collision: a short two-note descending cry
   * with a rough sawtooth timbre.
   */
  function playOuch() {
    playTone(500, 0.15, { type: 'sawtooth', vol: 0.12, slideTo: 340 });
    playTone(340, 0.22, { type: 'sawtooth', vol: 0.12, slideTo: 170, delay: 0.14 });
  }

  /**
   * Starts the looping background music at the developer-chosen maximum volume.
   * The element is created on first call and reused on restarts; if it is
   * already playing, this is a no-op so the music never restarts mid-run.
   */
  function playMusic() {
    if (!music) {
      music = new Audio('assets/audio/bgm.ogg');
      music.loop = true;
    }
    music.volume = MUSIC_MAX_VOLUME * masterVolume;
    music.playbackRate = 1;
    if (music.paused) music.play().catch(() => {});
  }

  /**
   * Stops the background music and rewinds it, so the next playMusic() call
   * starts the track from the beginning on a new run.
   */
  function stopMusic() {
    if (music && !music.paused) {
      music.pause();
      music.currentTime = 0;
    }
  }

  /**
   * Pauses the background music without rewinding, so the same point in the
   * track resumes when the game unpauses.
   */
  function pauseMusic() {
    if (music && !music.paused) music.pause();
  }

  /**
   * Resumes the background music from where it was paused, if any track is
   * loaded and not already playing.
   */
  function resumeMusic() {
    if (music && music.paused && music.currentTime > 0) {
      music.play().catch(() => {});
    }
  }

  /**
   * Sets the global master volume multiplier (0–1). Applies immediately to
   * the Web Audio gain node for sound effects and to the HTML5 Audio element
   * for the music track (which is capped at MUSIC_MAX_VOLUME * level).
   */
  function setVolume(level) {
    masterVolume = Math.max(0, Math.min(1, level));
    if (masterGain) masterGain.gain.value = masterVolume;
    if (music) music.volume = MUSIC_MAX_VOLUME * masterVolume;
  }

  /**
   * Scales the background music playback rate with the current game speed:
   * 1x at MUSIC_BASE_SPEED, rising linearly to MUSIC_MAX_RATE at MAX_SPEED.
   * The ramp is clamped, so the music never plays slower than normal (e.g.
   * after a collision drops the speed) or faster than the game's top speed.
   */
  function updateMusicRate() {
    if (music) {
      const t = (S.speed - MUSIC_BASE_SPEED) / (SG.MAX_SPEED - MUSIC_BASE_SPEED);
      music.playbackRate = 1 + Math.max(0, Math.min(1, t)) * (MUSIC_MAX_RATE - 1);
    }
  }

  SG.audio = {
    playTone,
    playSleighBells,
    playPop,
    playOuch,
    playMusic,
    stopMusic,
    pauseMusic,
    resumeMusic,
    setVolume,
    updateMusicRate
  };
})(window);