/**
 * Alert Sound Service — generates emergency alarm tones via Web Audio API.
 * No external audio files required — all sounds are synthesized.
 *
 * Sound types:
 *  - 'ambulance'  : Two-tone alternating siren (hi-lo, hi-lo)
 *  - 'fire'       : Rapid high-pitch pulsing fire alarm
 *  - 'warning'    : Single urgent beep for MEDIUM alerts
 *  - 'allclear'   : Rising gentle chime for resolved/cleared
 */

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startAt: number,
  duration: number,
  gainVal = 0.4,
  type: OscillatorType = 'sine'
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(gainVal, startAt);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.05);
}

/** Ambulance-style hi-lo siren — for CRITICAL ML alerts / gas leak / evacuation */
export function playAmbulanceSiren(repeats = 3) {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    for (let i = 0; i < repeats; i++) {
      const t = now + i * 0.9;
      // High tone sweep down
      const oscHi = ctx.createOscillator();
      const gainHi = ctx.createGain();
      oscHi.connect(gainHi); gainHi.connect(ctx.destination);
      oscHi.type = 'sawtooth';
      oscHi.frequency.setValueAtTime(960, t);
      oscHi.frequency.linearRampToValueAtTime(760, t + 0.4);
      gainHi.gain.setValueAtTime(0.35, t);
      gainHi.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      oscHi.start(t); oscHi.stop(t + 0.5);

      // Low tone sweep up
      const oscLo = ctx.createOscillator();
      const gainLo = ctx.createGain();
      oscLo.connect(gainLo); gainLo.connect(ctx.destination);
      oscLo.type = 'sawtooth';
      oscLo.frequency.setValueAtTime(760, t + 0.45);
      oscLo.frequency.linearRampToValueAtTime(960, t + 0.85);
      gainLo.gain.setValueAtTime(0.35, t + 0.45);
      gainLo.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      oscLo.start(t + 0.45); oscLo.stop(t + 0.95);
    }
  } catch (e) {
    console.warn('[AudioAlert] Failed to play ambulance siren:', e);
  }
}

/** Rapid fire alarm pulse — for FIRE / HIGH severity */
export function playFireAlarm(repeats = 6) {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    for (let i = 0; i < repeats; i++) {
      const t = now + i * 0.25;
      playTone(ctx, 1400, t, 0.12, 0.5, 'square');
    }
  } catch (e) {
    console.warn('[AudioAlert] Failed to play fire alarm:', e);
  }
}

/** Single warning beep — for MEDIUM alerts */
export function playWarningBeep() {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    playTone(ctx, 880, now, 0.15, 0.4, 'triangle');
    playTone(ctx, 1100, now + 0.18, 0.15, 0.4, 'triangle');
  } catch (e) {
    console.warn('[AudioAlert] Failed to play warning beep:', e);
  }
}

/** Gentle rising chime — for ALL CLEAR */
export function playAllClear() {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    [440, 550, 660, 880].forEach((f, i) => {
      playTone(ctx, f, now + i * 0.15, 0.3, 0.25, 'sine');
    });
  } catch (e) {
    console.warn('[AudioAlert] Failed to play all-clear:', e);
  }
}

/** Dispatch the right sound for a given ML risk score / severity label */
export function playAlertSound(severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO') {
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    switch (severity) {
      case 'CRITICAL': playAmbulanceSiren(4); break;
      case 'HIGH':     playFireAlarm(6);      break;
      case 'MEDIUM':   playWarningBeep();     break;
      case 'INFO':     playAllClear();        break;
      default: break;
    }
  } catch (e) {
    console.warn('[AudioAlert] Failed to trigger sound:', e);
  }
}

export function stopAlertSound() {
  try {
    if (audioCtx && audioCtx.state === 'running') {
      audioCtx.suspend();
    }
  } catch (e) {
    console.warn('[AudioAlert] Failed to stop audio:', e);
  }
}

export function unlockAudioContext(): boolean {
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    return true;
  } catch {
    return false;
  }
}
