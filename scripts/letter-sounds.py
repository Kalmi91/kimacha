#!/usr/bin/env python
"""The recordings of the Hungarian "letters and sounds" card (components/grammar/LetterSounds.tsx).

Every word and every single letter sound of the `sounds` block in data/games/grammar/hu/kiejtes-abc.json is spoken by Piper's
Imre voice (CC0, the Hungarian voice of the web build), so the card sounds the same everywhere, also where no Hungarian voice is
installed. A speech engine reads a lone letter by its name, so the single sounds are made from phonemes, not from text.

  pip install piper-tts numpy
  python -I -X utf8 scripts/letter-sounds.py <model.onnx>        (vits-piper-hu_HU-imre-medium of k2-fsa/sherpa-onnx tts-models)

Writes assets/letter-sounds/*.mp3 (ffmpeg on the PATH) and lib/letterSoundFiles.ts. Only missing files are made: delete one to redo it.
"""
import json
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np
from piper import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'letter-sounds'
RATE = 22050
HOP = 110
MIN_SOUND = 14  # a stop's release and its vowel can have a gap between them
MARKS = {'\u0301': '1', '\u0308': '2', '\u030b': '3'}  # ó -> o1, ö -> o2, ő -> o3
# The model does not speak a lone phoneme well, so a sound is the first stretch between silences of a made-up word: a vowel out of
# "Vtta", a consonant with the start of a short ö after it out of "Cötta" (as teachers say it), and of s and sz only the hiss.
VOWELS = {'a': 'ɑ', 'á': 'aː', 'e': 'ɛ', 'é': 'eː', 'i': 'i', 'í': 'iː', 'o': 'o', 'ó': 'oː', 'ö': 'ø', 'ő': 'øː', 'u': 'u', 'ú': 'uː', 'ü': 'y', 'ű': 'yː'}
HISS = {'s': 'ʃ', 'sz': 's'}
CONSONANTS = {'b': 'b', 'cs': 'tʃ', 'f': 'f', 'gy': 'ɟ', 'h': 'h', 'j': 'j', 'k': 'k', 'l': 'l', 'm': 'm', 'n': 'n', 'ny': 'ɲ', 'r': 'r', 't': 't', 'ty': 'c', 'v': 'v', 'z': 'z', 'zs': 'ʒ'}


def slug(text: str) -> str:
    return ''.join(MARKS.get(c, c) for c in unicodedata.normalize('NFD', text))


def trim(audio: np.ndarray, is_word: bool) -> np.ndarray:
    """Cuts the silence off both ends of a word (20 ms / 60 ms are kept) and fades the edges, so that no clip clicks."""
    frame = RATE // 100
    level = np.array([np.sqrt(np.mean(audio[i:i + frame] ** 2)) for i in range(0, len(audio) - frame, frame)])
    loud = np.nonzero(level > level.max() * 0.03)[0]
    cut = audio[max(0, (loud[0] - 2) * frame):(loud[-1] + 7) * frame].copy() if is_word else audio.copy()
    fade = min(len(cut) // 4, RATE // 100 if is_word else RATE // 40)
    cut[:fade // 3] *= np.linspace(0, 1, fade // 3)
    cut[-fade:] *= np.linspace(1, 0, fade)
    return cut * (0.8 / np.abs(cut).max())


def speak(voice: PiperVoice, phonemes: str, length: float) -> np.ndarray:
    config = SynthesisConfig(length_scale=length, noise_scale=0.3, noise_w_scale=0.0)
    return np.asarray(voice.phoneme_ids_to_audio(voice.phonemes_to_ids(list(phonemes)), config), dtype=np.float32)


def bands(audio: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Per HOP: the loudness, and the share of it above 2 kHz."""
    size = 512
    spectra = np.array([np.abs(np.fft.rfft(audio[k:k + size] * np.hanning(size))) ** 2 for k in range(0, len(audio) - size, HOP)])
    total = spectra.sum(1) + 1e-9
    return np.sqrt(total), spectra[:, int(2000 * size / RATE):].sum(1) / total


def cut_sound(voice: PiperVoice, letter: str) -> np.ndarray:
    if letter in VOWELS:
        audio = speak(voice, 'ˈ' + VOWELS[letter] + 'tːɑ', 1.7)
    elif letter in HISS:
        audio = speak(voice, 'mɑ' + HISS[letter] + 'ːːɑ', 3.0)
    else:
        audio = speak(voice, CONSONANTS[letter] + 'ˈøtːɑ', 1.5)
    level, high = bands(audio)
    if letter in HISS:
        # the frame where the hiss is purest, and as far around it as it stays one
        audible = np.where(level > level.max() * 0.01, high, 0)
        start = end = int(np.argmax(audible))
        while start > 0 and audible[start - 1] > 0.4 * audible.max():
            start -= 1
        while end + 1 < len(audible) and audible[end + 1] > 0.4 * audible.max():
            end += 1
        return audio[start * HOP:end * HOP]
    loud = level > level.max() * 0.12
    start = int(np.argmax(level > level.max() * 0.015)) if letter in CONSONANTS else int(np.argmax(loud))
    end = int(np.argmax(loud)) + MIN_SOUND
    while end < len(loud) and loud[end]:
        end += 1
    if letter in CONSONANTS:
        end -= (end - int(np.argmax(loud))) // 5
    return audio[max(0, start - 1) * HOP:end * HOP]


def main() -> None:
    voice = PiperVoice.load(sys.argv[1], sys.argv[1] + '.json')
    lesson = json.loads((ROOT / 'data/games/grammar/hu/kiejtes-abc.json').read_text('utf-8'))
    block = next(b for b in lesson['body'] if b['kind'] == 'sounds')
    words = {w['word'] for w in block['words']} | {w['word'] for d in block['duels'] for w in d} | {l['word'] for g in block['groups'] for l in g}
    letters = {p for w in block['words'] for p in w['parts']} | {l['letter'] for g in block['groups'] for l in g}
    OUT.mkdir(parents=True, exist_ok=True)
    names = [(f'w-{slug(w)}', w, True) for w in sorted(words)] + [(f'l-{slug(x)}', x, False) for x in sorted(letters)]
    for name, text, is_word in names:
        target = OUT / f'{name}.mp3'
        if target.exists():
            continue
        if is_word:
            config = SynthesisConfig(length_scale=1.25, noise_scale=0.35, noise_w_scale=0.2)
            raw = voice.phoneme_ids_to_audio(voice.phonemes_to_ids(voice.phonemize(text)[0]), config)
        else:
            raw = cut_sound(voice, text)
        audio = trim(np.asarray(raw, dtype=np.float32), is_word)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '48k', str(target)],
                       input=audio.astype('<f4').tobytes(), check=True)
    table = ''.join(f"  '{n}': () => require('../assets/letter-sounds/{n}.mp3'),\n" for n, _, _ in names)
    (ROOT / 'lib/letterSoundFiles.ts').write_text(
        '// Generated by scripts/letter-sounds.py. Metro needs the literal paths.\n'
        f'export const LETTER_SOUND_FILES: Record<string, () => number> = {{\n{table}}};\n', 'utf-8', newline='\n')


main()
