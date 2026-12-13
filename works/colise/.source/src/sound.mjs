// Small synthesized contact sounds; no files, music, ambient loop or network.
// Audio is optional: failure leaves a fully playable silent game.
export function contactSound() {
  let context = null,
    noise = null,
    enabled = true,
    unavailable = false,
    played = 0,
    paused = false;
  const voices = new Set();
  function silence() {
    for (const source of voices) {
      try {
        source.stop();
      } catch {}
    }
    voices.clear();
  }
  function unlock() {
    if (
      !enabled ||
      paused ||
      unavailable ||
      (navigator.userActivation && !navigator.userActivation.isActive)
    )
      return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) {
          unavailable = true;
          return;
        }
        context = new Audio();
        noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.18), context.sampleRate);
        const a = noise.getChannelData(0);
        let seed = 1741;
        for (let i = 0; i < a.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          a[i] = seed / 2147483648 - 1;
        }
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      unavailable = true;
      silence();
    }
  }
  function play(event) {
    if (
      !enabled ||
      paused ||
      !context ||
      context.state !== 'running' ||
      unavailable ||
      voices.size >= 4
    )
      return;
    try {
      const source = context.createBufferSource(),
        filter = context.createBiquadFilter(),
        gain = context.createGain();
      source.buffer = noise;
      const t = context.currentTime,
        sand = event.surface === 'sand',
        punch = event.kind === 'punch',
        land = event.kind === 'land';
      const duration = punch ? 0.032 : sand ? 0.13 : land ? 0.12 : 0.065;
      filter.type = 'bandpass';
      filter.frequency.value = punch ? 1800 : sand ? 1050 : land ? 180 : 340;
      filter.Q.value = sand ? 0.45 : punch ? 1.2 : 0.8;
      const volume = (punch ? 0.07 : sand ? 0.045 : land ? 0.1 : 0.065) * (event.strength ?? 1);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);
      let echo = null;
      if (event.surface === 'vault') {
        const delay = context.createDelay(0.1),
          tail = context.createGain();
        delay.delayTime.value = 0.052;
        tail.gain.value = 0.18;
        gain.connect(delay);
        delay.connect(tail);
        tail.connect(context.destination);
        echo = [delay, tail];
      }
      source.onended = () => {
        voices.delete(source);
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
        echo?.forEach((n) => n.disconnect());
      };
      voices.add(source);
      source.start(t);
      source.stop(t + duration + 0.08);
      played++;
    } catch {
      silence();
    }
  }
  return {
    unlock,
    play,
    flush(events) {
      // A slow frame must not schedule a machine-gun burst of steps.
      const landing = events.findLast
        ? events.findLast((e) => e.kind === 'land')
        : [...events].reverse().find((e) => e.kind === 'land');
      const step = [...events].reverse().find((e) => e.kind === 'step');
      if (landing) play(landing);
      else if (step) play(step);
    },
    pause() {
      paused = true;
      silence();
      if (context?.state === 'running') context.suspend().catch(() => {});
    },
    resume() {
      paused = false;
    },
    enable(value) {
      enabled = !!value;
      if (!enabled) silence();
    },
    stats: () => ({
      enabled,
      available: !unavailable,
      state: context?.state || 'locked',
      voices: voices.size,
      played,
    }),
  };
}
