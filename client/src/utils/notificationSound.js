// Original Web Audio API notification chimes (no copyrighted audio)
let audioCtx = null;
const tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('illusory-erp-notif-sound') : null;
let lastPlayedKey = '';

export const unlockNotificationAudio = async () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    return audioCtx.state === 'running';
  } catch {
    return false;
  }
};

export const playNotificationSound = async (variant = 'normal', volume = 0.7, dedupeId = '') => {
  if (variant === 'none') return { played: false, reason: 'muted' };
  const key = `${dedupeId || Date.now()}`;
  if (dedupeId && lastPlayedKey === key) return { played: false, reason: 'duplicate' };
  lastPlayedKey = key;

  // BroadcastChannel single-tab leader check
  if (channel) {
    channel.postMessage({ type: 'claim', tabId, key });
  }

  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return { played: false, reason: 'unsupported' };
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }
    if (audioCtx.state !== 'running') {
      return { played: false, reason: 'autoplay_blocked' };
    }

    const now = audioCtx.currentTime;
    const notes = variant === 'high' ? [587.33, 880, 1046.5] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)) * 0.2, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.18);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.19);
    });
    return { played: true };
  } catch {
    return { played: false, reason: 'error' };
  }
};
