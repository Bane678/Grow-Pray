"""Voiceover for Grow Pray reels, via ElevenLabs.

One voice for everything: the settings are read from GrowPray-Studio's
pipeline/config.json ("elevenlabs" section: voice, model, stability,
similarity, tempo), and the API key from GrowPray-Studio's .env (or the
ELEVENLABS_API_KEY environment variable). Change the voice there and both
studios follow. The key is never printed or copied.

Every line is cached by its text and settings in marketing/cache/eleven/, so
re-rendering a reel costs no credits; only new or changed lines are paid for.
Each new line prints how many characters it used.

Scripting rule from the owner's handover: when a prayer name stands alone, say
"prayer" with it ("your Asr prayer"), so the voice never blurs it into an
English word.
"""
import hashlib
import json
import os
import re
import subprocess
import urllib.error
import urllib.request

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUDIO = os.environ.get('GROWPRAY_STUDIO', r'E:\Coding\GrowPray-Studio')
CACHE = os.path.join(ROOT, 'marketing', 'cache', 'eleven')
SR_OUT = 44100
API = 'https://api.elevenlabs.io/v1'

# Same premade voice IDs as GrowPray-Studio's pipeline/eleven_voice.py.
KNOWN_VOICES = {
    'liam': 'TX3LPaxmHKxFdv7VOQHJ', 'chris': 'iP95p4xoKVk53GoZ742B',
    'charlie': 'IKne3meq5aSn9XLyUdCD', 'brian': 'nPczCjzI2devNBz1zQrb',
    'george': 'JBFqnCBsd6RMkjVDRZzb', 'daniel': 'onwK4e9ZLuTAKqWW03F9',
    'sarah': 'EXAVITQu4vr4xnSDxMaL',
}
DEFAULTS = {'model_id': 'eleven_v4', 'voice': 'liam', 'stability': 0.42,
            'similarity': 0.78, 'tempo': 1.08, 'pronunciations': {}}

chars_used = 0  # new characters sent this run (cached lines cost nothing)


def config():
    cfg = dict(DEFAULTS)
    try:
        with open(os.path.join(STUDIO, 'pipeline', 'config.json'), encoding='utf-8') as f:
            cfg.update(json.load(f).get('elevenlabs', {}))
    except OSError:
        pass
    return cfg


def _api_key():
    key = os.environ.get('ELEVENLABS_API_KEY', '').strip()
    if key:
        return key
    try:
        with open(os.path.join(STUDIO, '.env'), encoding='utf-8') as f:
            for line in f:
                m = re.match(r'\s*ELEVENLABS_API_KEY\s*=\s*["\']?([^"\'\s]+)', line)
                if m:
                    return m.group(1)
    except OSError:
        pass
    raise SystemExit('No ElevenLabs key found. It normally lives in GrowPray-Studio\\.env; '
                     'run `npx -y @elevenlabs/cli@latest onboard init` there to sign in, '
                     'or render with --no-voice.')


def _pronounce(text, custom):
    for word in sorted(custom, key=len, reverse=True):
        text = re.sub(rf'\b{re.escape(word)}\b', custom[word], text)
    return text


def _synthesise(text, cfg):
    """Return MP3 bytes for one line, from the cache when we've said it before."""
    global chars_used
    voice = cfg['voice']
    voice_id = KNOWN_VOICES.get(voice.lower(), voice)
    settings = {'stability': float(cfg['stability']), 'similarity_boost': float(cfg['similarity'])}
    digest = hashlib.sha256(json.dumps([text, voice_id, cfg['model_id'], settings],
                                       sort_keys=True).encode()).hexdigest()[:20]
    path = os.path.join(CACHE, f'{digest}.mp3')
    if os.path.exists(path):
        with open(path, 'rb') as f:
            return f.read()
    body = json.dumps({'text': text, 'model_id': cfg['model_id'], 'voice_settings': settings}).encode()
    req = urllib.request.Request(f'{API}/text-to-speech/{voice_id}?output_format=mp3_44100_128',
                                 data=body, method='POST',
                                 headers={'xi-api-key': _api_key(), 'Content-Type': 'application/json',
                                          'Accept': 'audio/mpeg'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            mp3 = r.read()
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors='replace')[:300]
        raise SystemExit(f'ElevenLabs refused the line ({e.code}): {detail}')
    os.makedirs(CACHE, exist_ok=True)
    with open(path, 'wb') as f:
        f.write(mp3)
    chars_used += len(text)
    print(f'  ElevenLabs: {len(text)} chars  "{text[:50]}"', flush=True)
    return mp3


def speak(text):
    """Return the line as stereo float audio at 44.1 kHz: the locked ElevenLabs
    voice, sped up by the configured tempo (pitch kept), silence trimmed at
    both ends, rumble cut, gentle compression and a little presence."""
    cfg = config()
    spoken = _pronounce(text, cfg.get('pronunciations') or {})
    mp3 = _synthesise(spoken, cfg)
    tempo = float(cfg.get('tempo', 1.0))
    trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03'
    chain = ','.join([
        f'atempo={tempo:.3f}' if abs(tempo - 1) > 0.01 else 'anull',
        trim, 'areverse', trim, 'areverse',
        'highpass=f=80', 'acompressor=threshold=-20dB:ratio=3:attack=4:release=90',
        'equalizer=f=3200:t=q:w=1.2:g=2',
    ])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-af', chain,
                          '-f', 'f32le', '-ar', str(SR_OUT), '-ac', '2', '-'],
                         input=mp3, capture_output=True, check=True).stdout
    out = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    peak = np.max(np.abs(out)) or 1.0
    return out / peak


def remaining():
    """(used, limit) characters on the ElevenLabs plan, or None if unreachable."""
    try:
        req = urllib.request.Request(f'{API}/user/subscription', headers={'xi-api-key': _api_key()})
        d = json.load(urllib.request.urlopen(req, timeout=15))
        return d['character_count'], d['character_limit']
    except Exception:
        return None
