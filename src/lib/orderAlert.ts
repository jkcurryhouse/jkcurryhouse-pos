"use client";

/**
 * Sound for new website orders, played on this terminal.
 *
 * The chime is synthesised with the Web Audio API, so there is no sound file to host or
 * cache. Browsers only allow audio after someone has tapped or typed on the page, so
 * `unlockOrderAlertAudio` is called on the first tap/key press (signing in counts).
 *
 * Whether this terminal plays the sound is saved per device, like the printer settings.
 */

const SOUND_KEY = "jkpos-order-sound";

export function orderSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setOrderSoundEnabled(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {}
}

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  return ctx;
}

/** Call from a tap or key press: browsers keep audio muted until then. */
export function unlockOrderAlertAudio() {
  const c = audioContext();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

/** True once the browser lets this page play sound. */
export function orderAlertAudioReady(): boolean {
  return !!ctx && ctx.state === "running";
}

/**
 * A bright three-note "ding-ding-ding", loud enough to hear over a busy kitchen.
 * Returns false if the browser is still blocking audio (no tap yet).
 */
export function playOrderChime(): boolean {
  const c = audioContext();
  if (!c) return false;
  if (c.state === "suspended") {
    void c.resume().catch(() => {});
    if (c.state === "suspended") return false;
  }
  const start = c.currentTime + 0.02;
  const master = c.createGain();
  master.gain.value = 0.9;
  master.connect(c.destination);

  // E6, G6, C7, twice: a bell tone (sine + soft octave overtone) with a quick decay.
  const notes = [1318.5, 1568, 2093, 1318.5, 1568, 2093];
  notes.forEach((freq, i) => {
    const t = start + i * 0.16 + (i >= 3 ? 0.25 : 0);
    for (const [mult, level] of [[1, 0.6], [2, 0.15]] as const) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq * mult;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(level, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.55);
    }
  });
  return true;
}
