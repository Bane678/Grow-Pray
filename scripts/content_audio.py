"""Sound design for Grow Pray reels, generated in code.

Nothing here is music and nothing needs a licence: the whooshes, pops, impact,
riser and wind are synthesised from noise and sine sweeps, and the coin and
chime are the app's own sound effects. The mix is normalised to the loudness
TikTok, Reels and Shorts play at (about -14 LUFS), so posts don't sound quiet
next to everything else in the feed.

Used by content_render.py; build a Mix, add events, then call write().
"""
import json
import os
import re
import subprocess
import wave

import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOUNDS = os.path.join(ROOT, 'assets', 'sounds')
APP_SOUNDS = {
    'coin': 'xp_sound.mp3',
    'chime': 'challenge_complete.wav',
    'chop': 'Axe_Cut.mp3',
}
TARGET_LUFS = -14.0
TRUE_PEAK = -1.5


def _t(dur):
    return np.arange(int(dur * SR)) / SR


def _norm(x, peak=1.0):
    m = np.max(np.abs(x)) or 1.0
    return x * (peak / m)


def _stereo(mono, pan=0.0):
    """pan -1 (left) .. 1 (right), equal power."""
    a = (pan + 1) * np.pi / 4
    return np.stack([mono * np.cos(a), mono * np.sin(a)], axis=1)


def _lowpass_fft(x, cutoff, order=2):
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    spec /= (1 + (f / cutoff) ** (2 * order)) ** 0.5
    return np.fft.irfft(spec, len(x))


def _sweep_lowpass(noise, f0, f1):
    """One-pole lowpass whose cutoff glides from f0 to f1 (exponentially)."""
    n = len(noise)
    fc = f0 * (f1 / f0) ** np.linspace(0, 1, n)
    a = 1 - np.exp(-2 * np.pi * fc / SR)
    out = np.empty(n)
    y = 0.0
    for i in range(n):
        y += a[i] * (noise[i] - y)
        out[i] = y
    return out


def whoosh(rng, dur=0.42):
    """Air rushing past: band of noise sweeping up then fading, panned across."""
    t = np.linspace(0, 1, int(dur * SR))
    noise = rng.standard_normal(len(t))
    low = _sweep_lowpass(noise, 300, 4500)
    body = low - _sweep_lowpass(low, 120, 1400)  # take the rumble out
    env = np.sin(np.pi * np.clip(t, 0, 1) ** 0.65) ** 2
    mono = _norm(body * env)
    pan = np.linspace(-0.6, 0.6, len(t))
    a = (pan + 1) * np.pi / 4
    return np.stack([mono * np.cos(a), mono * np.sin(a)], axis=1)


def pop(rng, pitch=1.0):
    """Short soft blip for a word landing on screen."""
    t = _t(0.075)
    f = 1150 * pitch * (0.55 + 0.45 * np.exp(-t * 60))
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 48)
    click = rng.standard_normal(len(t)) * np.exp(-t * 900) * 0.25
    return _stereo(_norm(tone + click), rng.uniform(-0.25, 0.25))


def impact(rng):
    """Low hit for the hook: a pitch-dropping sub thump plus a dull transient."""
    t = _t(1.1)
    f = 42 + 70 * np.exp(-t * 10)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.8)
    hit = _lowpass_fft(rng.standard_normal(len(t)), 900) * np.exp(-t * 28)
    mono = np.tanh(1.6 * _norm(sub + 0.8 * _norm(hit)))
    return _stereo(_norm(mono))


def riser(rng, dur=1.1):
    """Noise that builds and brightens into a reveal, ending on the cut."""
    t = np.linspace(0, 1, int(dur * SR))
    body = _sweep_lowpass(rng.standard_normal(len(t)), 250, 7000)
    env = t ** 2.2 * (1 - np.clip((t - 0.96) / 0.04, 0, 1))
    left = _norm(body * env)
    right = _norm(_sweep_lowpass(rng.standard_normal(len(t)), 250, 7000) * env)
    return np.stack([left, right], axis=1)


def wind(rng, dur):
    """A quiet bed of moving air so the reel is never dead silent."""
    n = int(dur * SR) + SR
    t = np.arange(n) / SR
    chans = []
    for k in range(2):
        base = _lowpass_fft(rng.standard_normal(n), 380, order=1)
        gust = 0.65 + 0.35 * np.sin(2 * np.pi * (0.11 + 0.03 * k) * t + rng.uniform(0, 6.3))
        chans.append(_norm(base * gust))
    out = np.stack(chans, axis=1)[: int(dur * SR)]
    fade = min(len(out), int(0.4 * SR))
    ramp = np.linspace(0, 1, fade)[:, None]
    out[:fade] *= ramp
    out[-fade:] *= ramp[::-1]
    return out


_cache = {}


def app_sound(name, pitch=1.0):
    """Decode one of the app's own sounds; pitch > 1 plays it higher."""
    if name not in APP_SOUNDS:
        raise SystemExit(f"Unknown sound '{name}'. Use one of: {', '.join(APP_SOUNDS)}")
    if name not in _cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SOUNDS, APP_SOUNDS[name]),
                              '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                             capture_output=True, check=True).stdout
        _cache[name] = _norm(np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64))
    snd = _cache[name]
    if abs(pitch - 1) < 1e-3:
        return snd
    idx = np.arange(0, len(snd) - 1, pitch)
    lo = idx.astype(int)
    frac = (idx - lo)[:, None]
    return snd[lo] * (1 - frac) + snd[lo + 1] * frac


# Levels before loudness normalisation, relative to each sound's own peak.
LEVELS = {'wind': 0.05, 'pop': 0.16, 'whoosh': 0.34, 'impact': 0.9, 'riser': 0.42,
          'coin': 0.5, 'chime': 0.62, 'chop': 0.45}
# With a voiceover the effects step back: the voice carries the reel, and
# word pops under speech just sound busy.
VOICED_LEVELS = dict(LEVELS, wind=0.035, pop=0.06, whoosh=0.24, impact=0.7, riser=0.3,
                     coin=0.36, chime=0.45)
VOICE_GAIN = 0.95
DUCK = 0.55      # effects drop to 45% while the voice is speaking


class Mix:
    def __init__(self, dur, seed=7, voiced=False):
        self.n = int(round(dur * SR))
        self.buf = np.zeros((self.n, 2))
        self.vox = np.zeros((self.n, 2)) if voiced else None
        self.levels = VOICED_LEVELS if voiced else LEVELS
        self.rng = np.random.default_rng(seed)

    def add(self, at, sound, gain, target=None):
        target = self.buf if target is None else target
        start = int(round(at * SR))
        if start < 0:
            sound = sound[-start:]
            start = 0
        end = min(self.n, start + len(sound))
        if end > start:
            target[start:end] += sound[: end - start] * gain

    def voice(self, at, line):
        self.add(at, line, VOICE_GAIN, target=self.vox)

    def event(self, kind, at, pitch=1.0):
        r = self.rng
        if kind == 'pop':
            snd = pop(r, pitch)
        elif kind == 'whoosh':
            snd = whoosh(r)
            at -= len(snd) / SR * 0.55  # peak lands on the cut
        elif kind == 'impact':
            snd = impact(r)
        elif kind == 'riser':
            snd = riser(r)
            at -= len(snd) / SR  # ends on the cut
        else:
            snd = app_sound(kind, pitch)
        self.add(at, snd, self.levels.get(kind, 0.5))

    def bed(self):
        self.add(0, wind(self.rng, self.n / SR), self.levels['wind'])

    def _ducked(self):
        """Effects bus pushed down wherever the voice is speaking, smoothly."""
        if self.vox is None:
            return self.buf
        level = np.abs(self.vox).max(axis=1)
        win = int(0.12 * SR)
        csum = np.concatenate([[0.0], np.cumsum(level)])
        idx = np.arange(len(level))
        lo, hi = np.clip(idx - win // 2, 0, len(level)), np.clip(idx + win // 2, 0, len(level))
        env = (csum[hi] - csum[lo]) / np.maximum(hi - lo, 1)  # moving average, O(n)
        env = np.clip(env / (env.max() * 0.25 or 1), 0, 1)
        gain = 1 - DUCK * env
        return self.buf * gain[:, None] + self.vox

    def write(self, path, tmp_dir):
        """Write the mix as AAC-ready WAV normalised to platform loudness."""
        raw = os.path.join(tmp_dir, 'mix_raw.wav')
        x = np.tanh(self._ducked() * 1.1) / np.tanh(1.1)  # gentle safety clip
        with wave.open(raw, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(x, -1, 1) * 32000).astype('<i2').tobytes())
        # Two-pass loudnorm: measure, then apply linearly so nothing pumps.
        probe = subprocess.run(
            ['ffmpeg', '-hide_banner', '-i', raw, '-af',
             f'loudnorm=I={TARGET_LUFS}:TP={TRUE_PEAK}:LRA=11:print_format=json', '-f', 'null', '-'],
            capture_output=True, text=True)
        m = json.loads(re.findall(r'\{[^{}]+\}', probe.stderr)[-1])
        af = (f"loudnorm=I={TARGET_LUFS}:TP={TRUE_PEAK}:LRA=11:measured_I={m['input_i']}:"
              f"measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
              f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,"
              f"alimiter=limit={10 ** (TRUE_PEAK / 20):.3f}:level=disabled")
        r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-af', af,
                            '-ar', str(SR), path], capture_output=True, text=True)
        if r.returncode:
            raise SystemExit(f'Audio normalise failed:\n{r.stderr[-1200:]}')
        return path
