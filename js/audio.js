/**
 * audio.js — Web Audio API sound effects and looping background music for
 * Santa's Delivery Run.
 *
 * Sound effects are synthesised with the Web Audio API, so no audio files are
 * needed. Background music is a looping HTML5 Audio element loaded from
 * `assets/audio/`, played at 30% volume. The audio context is created lazily
 * on the first user gesture (the start button click) to satisfy browser
 * autoplay policies. Exposes `SantaGame.audio` with playSleighBells(),
 * playPop(base), playOuch(), playMusic() and stopMusic().
 */
(function (global) {
  'use strict';
  const SG = global.SantaGame;
  let audioCtx = null;
  let music = null;

  /**
   * Returns the shared AudioContext, creating it on first use and resuming it
   * if the browser has suspended it.
   */
  function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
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
    osc.connect(gain).connect(ctx.destination);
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
   * Starts the looping background music at 30% volume. The element is created
   * on first call and reused on restarts; if it is already playing, this is a
   * no-op so the music never restarts mid-run.
   */
  function playMusic() {
    if (!music) {
      music = new Audio('assets/audio/bgm.mp3');
      music.loop = true;
      music.volume = 0.3;
    }
    if (music.paused) music.play().catch(() => {});
  }

  SG.audio = { playTone, playSleighBells, playPop, playOuch, playMusic, stopMusic };
})(window);