// Generates the original Going Once sound effects and background loop as mono 16-bit WAV files.
// Run from the repository root: node apps/mobile/scripts/make-sounds.mjs
// Output is deterministic (seeded noise), so regenerating produces identical files.
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { stdout } from 'node:process';
import { URL } from 'node:url';

const out = new URL('../assets/table/', import.meta.url);
const TAU = Math.PI * 2;

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

function wav(name, samples, rate, peak = 0.8) {
  const max = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 1e-9);
  const gain = peak / max;
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * gain)) * 32767), 44 + i * 2));
  writeFileSync(new URL(name, out), b);
  stdout.write(name + ' ' + (b.length / 1024).toFixed(1) + ' KB ' + (samples.length / rate).toFixed(2) + ' s\n');
}

// ---------- Sound effects (44.1 kHz) ----------
const SR = 44100;
const buffer = (seconds) => new Float32Array(Math.ceil(seconds * SR));
const fadeIn = (t, a) => Math.min(1, t / a);

// New lot: a two-strike desk bell.
{
  const s = buffer(1.1);
  const partials = [
    [1, 1, 1.0],
    [2.0, 0.45, 0.6],
    [2.76, 0.3, 0.4],
    [5.4, 0.12, 0.2],
  ];
  for (const [start, base, level] of [
    [0, 1318.5, 0.8],
    [0.16, 1318.5, 1],
  ]) {
    for (let i = Math.floor(start * SR); i < s.length; i++) {
      const t = i / SR - start;
      let v = 0;
      for (const [ratio, amp, decay] of partials) v += amp * Math.sin(TAU * base * ratio * t) * Math.exp(-t / decay);
      s[i] += level * v * fadeIn(t, 0.002);
    }
  }
  wav('lot.wav', s, SR, 0.55);
}

// Raise and lower: short pitched pops that sweep up or down.
function pop(name, from, to) {
  const s = buffer(0.12);
  let phase = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / SR;
    const f = from * (to / from) ** Math.min(1, t / 0.07);
    phase += (TAU * f) / SR;
    s[i] = (Math.sin(phase) + 0.25 * Math.sin(2 * phase)) * fadeIn(t, 0.003) * Math.exp(-t / 0.035);
  }
  wav(name, s, SR, 0.45);
}
pop('up.wav', 520, 880);
pop('down.wav', 760, 430);

// Bid: a wooden gavel knock.
{
  const s = buffer(0.3);
  const noise = rng(7);
  let lp = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / SR;
    const body = Math.sin(TAU * (150 + 90 * Math.exp(-t / 0.01)) * t) * Math.exp(-t / 0.06);
    const wood = Math.sin(TAU * 960 * t) * Math.exp(-t / 0.018) * 0.6 + Math.sin(TAU * 1720 * t) * Math.exp(-t / 0.01) * 0.25;
    lp += 0.35 * (noise() * 2 - 1 - lp);
    const click = lp * Math.exp(-t / 0.004) * 0.8;
    s[i] = (body + wood + click) * fadeIn(t, 0.0008);
  }
  wav('bid.wav', s, SR, 0.7);
}

// Tap: a soft interface click.
{
  const s = buffer(0.06);
  const noise = rng(11);
  for (let i = 0; i < s.length; i++) {
    const t = i / SR;
    s[i] = (Math.sin(TAU * 1650 * t) * 0.8 + (noise() * 2 - 1) * 0.15) * fadeIn(t, 0.001) * Math.exp(-t / 0.012);
  }
  wav('tap.wav', s, SR, 0.3);
}

// Tap 2: a warm auction-chip clack with a tiny double bounce.
{
  const s = buffer(0.11);
  const noise = rng(29);
  for (const start of [0, 0.032]) {
    for (let i = Math.floor(start * SR); i < s.length; i++) {
      const t = i / SR - start;
      const body = Math.sin(TAU * 720 * t) * 0.65 + Math.sin(TAU * 1180 * t) * 0.3;
      const click = (noise() * 2 - 1) * 0.18;
      s[i] += (body + click) * fadeIn(t, 0.001) * Math.exp(-t / 0.014) * (start ? 0.5 : 1);
    }
  }
  wav('tap2.wav', s, SR, 0.34);
}

// Tap 3: a short, bright ticket-stub pluck.
{
  const s = buffer(0.14);
  let phase = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / SR;
    const f = t < 0.045 ? 660 : 880;
    phase += (TAU * f) / SR;
    s[i] = (Math.sin(phase) + 0.22 * Math.sin(phase * 2.01)) * fadeIn(t, 0.002) * Math.exp(-t / 0.04);
  }
  wav('tap3.wav', s, SR, 0.36);
}

// ---------- Background loop (22.05 kHz) ----------
// A mellow lounge groove: electric piano chords, round bass, brushes and a sparse vibraphone line.
{
  const R = 22050;
  const bpm = 72;
  const beat = 60 / bpm;
  const bars = 8;
  const length = Math.round(bars * 4 * beat * R);
  const tail = Math.round(3 * R);
  const mix = new Float32Array(length + tail);
  const noise = rng(42);
  const at = (b) => Math.round(b * beat * R);

  // Electric piano: two-operator FM with a decaying index, slow tremolo and a slightly detuned double.
  function keys(note, startBeat, beats, vel) {
    const f = midi(note);
    const start = at(startBeat);
    const end = Math.min(mix.length, start + Math.round((beats * beat + 1.6) * R));
    const hold = beats * beat;
    for (let i = start; i < end; i++) {
      const t = (i - start) / R;
      const release = t > hold ? Math.exp(-(t - hold) / 0.35) : 1;
      const env = fadeIn(t, 0.006) * Math.exp(-t / 2.2) * release;
      const index = 1.6 * Math.exp(-t / 0.35) + 0.15;
      const trem = 1 - 0.12 * (0.5 + 0.5 * Math.sin(TAU * 4.2 * t));
      const a = Math.sin(TAU * f * t + index * Math.sin(TAU * f * t));
      const b = Math.sin(TAU * f * 1.0025 * t + index * 0.8 * Math.sin(TAU * f * 1.0025 * t));
      mix[i] += vel * env * trem * (a + 0.6 * b) * 0.11;
    }
  }
  function bass(note, startBeat, beats, vel) {
    const f = midi(note);
    const start = at(startBeat);
    const hold = beats * beat;
    const end = Math.min(mix.length, start + Math.round((hold + 0.3) * R));
    for (let i = start; i < end; i++) {
      const t = (i - start) / R;
      const release = t > hold ? Math.exp(-(t - hold) / 0.08) : 1;
      const env = fadeIn(t, 0.012) * (0.55 + 0.45 * Math.exp(-t / 0.4)) * release;
      mix[i] += vel * env * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) * 0.32;
    }
  }
  function vibe(note, startBeat, vel) {
    const f = midi(note);
    const start = at(startBeat);
    const end = Math.min(mix.length, start + Math.round(1.8 * R));
    for (let i = start; i < end; i++) {
      const t = (i - start) / R;
      const env = fadeIn(t, 0.004) * Math.exp(-t / 0.7);
      const vib = 1 + 0.003 * Math.sin(TAU * 5 * t);
      mix[i] += vel * env * (Math.sin(TAU * f * vib * t) + 0.15 * Math.sin(TAU * 4 * f * t) * Math.exp(-t / 0.15)) * 0.09;
    }
  }
  function kick(startBeat, vel) {
    const start = at(startBeat);
    for (let i = start; i < Math.min(mix.length, start + Math.round(0.35 * R)); i++) {
      const t = (i - start) / R;
      mix[i] += vel * Math.sin(TAU * (52 + 40 * Math.exp(-t / 0.03)) * t) * Math.exp(-t / 0.12) * 0.35;
    }
  }
  function brush(startBeat, vel, decay) {
    const start = at(startBeat);
    let lp = 0;
    for (let i = start; i < Math.min(mix.length, start + Math.round((decay * 5) * R)); i++) {
      const t = (i - start) / R;
      const n = noise() * 2 - 1;
      lp += 0.5 * (n - lp);
      mix[i] += vel * (n - lp) * fadeIn(t, 0.012) * Math.exp(-t / decay) * 0.05;
    }
  }

  const progression = [
    { root: 41, voicing: [57, 60, 64, 67] }, // Fmaj9
    { root: 38, voicing: [57, 60, 64, 65] }, // Dm9
    { root: 43, voicing: [58, 62, 65, 69] }, // Gm9
    { root: 36, voicing: [58, 62, 64, 69] }, // C13
    { root: 41, voicing: [57, 60, 64, 67] }, // Fmaj9
    { root: 38, voicing: [57, 60, 64, 65] }, // Dm9
    { root: 46, voicing: [57, 60, 62, 65] }, // Bbmaj9
    { root: 36, voicing: [58, 62, 64, 69] }, // C13
  ];
  const swing = 0.62;
  progression.forEach(({ root, voicing }, bar) => {
    const b = bar * 4;
    voicing.forEach((n, i) => keys(n, b + i * 0.012, 1.8, 0.9));
    voicing.forEach((n) => keys(n, b + 2 + swing, 1.2, 0.55));
    bass(root, b, 1.6, 1);
    bass(bar % 2 ? root + 7 : root + 12, b + 2, 0.9, 0.8);
    bass(root + 5, b + 3 + swing, 0.35, 0.55);
    kick(b, 0.9);
    kick(b + 2 + swing, 0.5);
    brush(b + 1, 1, 0.09);
    brush(b + 3, 1, 0.09);
    for (let e = 0; e < 4; e++) {
      brush(b + e, 0.35, 0.025);
      brush(b + e + swing, 0.25, 0.02);
    }
  });
  // Sparse vibraphone phrase answering at the end of each four-bar line.
  [
    [3 * 4 + 0, 76],
    [3 * 4 + 0 + swing, 74],
    [3 * 4 + 1 + swing, 72],
    [3 * 4 + 3, 69],
    [7 * 4 + 0, 77],
    [7 * 4 + 1, 76],
    [7 * 4 + 1 + swing, 74],
    [7 * 4 + 2 + swing, 72],
  ].forEach(([b, n]) => vibe(n, b, 1));
  // A whisper of record crackle.
  for (let i = 0; i < length; i++) if (noise() < 0.0004) mix[i] += (noise() * 2 - 1) * 0.06;

  // Wrap the decaying tail into the start so the loop is seamless, then warm it with a gentle low-pass.
  const loop = mix.slice(0, length);
  for (let i = 0; i < tail; i++) loop[i] += mix[length + i];
  let lp = loop[length - 1];
  for (let i = 0; i < length; i++) {
    lp += 0.45 * (loop[i] - lp);
    loop[i] = lp;
  }
  // Remove any final sub-sample DC step at the wrap point without flattening the musical attack.
  const seam = Math.round(0.04 * R);
  const correction = loop[length - 1] - loop[0];
  for (let i = 0; i < seam; i++) loop[i] += correction * (1 - i / seam);
  wav('music.wav', loop, R, 0.7);
}
