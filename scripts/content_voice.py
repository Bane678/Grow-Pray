"""Voiceover for Grow Pray reels, generated on this machine.

Uses Kokoro-82M (Apache-2.0) through kokoro-onnx, on the CPU, with the model
files in marketing/models/ (not committed; see marketing/README.md to fetch
them). Nothing is sent anywhere and nothing costs money per line.

English voice models mispronounce Islamic terms ("SAL-uh" for salah, "AL-uh"
for Allah), so LEXICON overrides those words with the right sounds. Add to it
whenever a reel says a word wrong.
"""
import os
import re
import subprocess

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, 'marketing', 'models')
MODEL = os.path.join(MODELS, 'kokoro-v1.0.onnx')
VOICES = os.path.join(MODELS, 'voices-v1.0.bin')
SR_OUT = 44100
DEFAULT_VOICE = 'af_heart'
DEFAULT_SPEED = 1.08

# word -> IPA (Kokoro's phoneme set). One entry covers both accents unless a
# (us, gb) pair is given. Keys are lowercase, apostrophes kept.
LEXICON = {
    'salah': 'səlˈɑː', 'salat': 'səlˈɑːt', 'salaah': 'səlˈɑː',
    'fajr': ('fˈʌdʒɚ', 'fˈʌdʒə'),
    'dhuhr': ('ðˈʊhɚ', 'ðˈʊhə'), 'zuhr': ('zˈʊhɚ', 'zˈʊhə'),
    'asr': ('ˈʌsɚ', 'ˈʌsə'),
    'maghrib': 'mˈʌɡɹɪb',
    'isha': 'ˈiːʃɑː',
    'allah': 'ɐlˈɑː', "allah's": 'ɐlˈɑːz',
    "qur'an": 'kʊɹˈɑːn', 'quran': 'kʊɹˈɑːn',
    'dhikr': ('ðˈɪkɚ', 'ðˈɪkə'),
    'wudu': 'wʊdˈuː', 'wudhu': 'wʊdˈuː',
    'jannah': 'dʒˈʌnə',
    'deen': 'dˈiːn',
    'sunnah': 'sˈʊnə',
    'hadith': 'hɐdˈiːθ',
    'adhan': 'ɐðˈɑːn',
    'tasbih': 'tʌsbˈiː',
    'dua': 'dˈuːɑː', 'duas': 'dˈuːɑːz',
    'qibla': 'kˈɪblə', 'qiblah': 'kˈɪblə',
    'ramadan': 'ɹˌʌmɐdˈɑːn',
    'taraweeh': 'tˌɑːɹɑːwˈiː',
    'jumuah': 'dʒˈʊmʊʔɑː', "jumu'ah": 'dʒˈʊmʊʔɑː',
    'inshallah': 'ɪnʃˈɑːʔɐlˌɑː', 'sha': 'ʃˈɑː',
    'alhamdulillah': 'ˌælhˌʌmdʊlɪlˈɑː',
    'subhanallah': 'sˌʊbhˌɑːnɐlˈɑː',
    'bismillah': 'bˌɪsmɪlˈɑː',
    'mashallah': 'mˌɑːʃɑːʔɐlˈɑː',
    'astaghfirullah': 'ɐstˌʌɣfɪɹʊlˈɑː',
    'ummah': 'ˈʊmə',
    'imaan': 'iːmˈɑːn', 'iman': 'iːmˈɑːn',
}

_kokoro = None


def available():
    return os.path.exists(MODEL) and os.path.exists(VOICES)


def _engine():
    global _kokoro
    if _kokoro is None:
        if not available():
            raise SystemExit('Voiceover needs the Kokoro model in marketing/models/. '
                             'See "Voiceover" in marketing/README.md.')
        try:
            from kokoro_onnx import Kokoro
        except ImportError:
            raise SystemExit('Voiceover needs kokoro-onnx: python -m pip install kokoro-onnx==0.6.1')
        _kokoro = Kokoro(MODEL, VOICES)
    return _kokoro


def lang_for(voice):
    return 'en-gb' if voice.startswith('b') else 'en-us'


def to_phonemes(text, lang):
    """Phonemise text, swapping in LEXICON pronunciations word by word.
    Plain stretches are phonemised together so their rhythm stays natural."""
    k = _engine()
    out, plain = [], []

    def flush():
        if plain:
            out.append(k.tokenizer.phonemize(' '.join(plain), lang))
            plain.clear()

    for tok in text.split():
        m = re.match(r"^([\"'(]*)([A-Za-z’']+?)([.,!?;:\"')]*)$", tok)
        key = m.group(2).replace('’', "'").lower() if m else None
        if key in LEXICON:
            flush()
            ipa = LEXICON[key]
            if isinstance(ipa, tuple):
                ipa = ipa[1] if lang == 'en-gb' else ipa[0]
            out.append(ipa + m.group(3))
        else:
            plain.append(tok)
    flush()
    return ' '.join(out)


def speak(text, voice=DEFAULT_VOICE, speed=DEFAULT_SPEED):
    """Return the line as stereo float audio at 44.1 kHz, lightly polished
    (rumble cut, gentle compression, a little presence)."""
    k = _engine()
    lang = lang_for(voice)
    audio, sr = k.create(to_phonemes(text, lang), voice=voice, speed=speed, lang=lang,
                         is_phonemes=True, sentence_pause=0.18, clause_pause=0.08)
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-',
         '-af', 'highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=4:release=90,'
                'equalizer=f=3200:t=q:w=1.2:g=2.5',
         '-f', 'f32le', '-ar', str(SR_OUT), '-ac', '2', '-'],
        input=np.asarray(audio, dtype=np.float32).tobytes(), capture_output=True, check=True).stdout
    out = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    peak = np.max(np.abs(out)) or 1.0
    return out / peak
