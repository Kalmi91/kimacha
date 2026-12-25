"""Makes the recordings of the sound lessons (data/grammar/sounds-hu.json) as bundled mp3 files and
the table of them (lib/letterSoundFiles.ts). The voice is Supertonic 3; Whisper listens to every word, and a word that it hears
as something else is made again, so a take that says the wrong word is not kept.

    pip install sherpa-onnx numpy     (and ffmpeg)
    python scripts/letter-sounds.py <sherpa-onnx-supertonic-3-tts-int8 folder> <sherpa-onnx-whisper-turbo folder>

Both models are in the releases of k2-fsa/sherpa-onnx (tts-models, asr-models). Only missing files are made: delete one to redo it.
"""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np
import sherpa_onnx

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/letter-sounds'
MARKS = {'\u0301': '1', '\u0308': '2', '\u030b': '3'}
RATE = 44100
STEP = RATE // 100
SPEAKER = 0
TRIES = 8
BATCH = 8

# In Hungarian the voice says "zs" as "s", so words with it are spoken in a language that writes the same sounds as ž.
FOREIGN = {'zseb': ('Žeb.', 'hr'), 'zsír': ('Žír.', 'sk'), 'dzsem': ('Džem.', 'hr'), 'dzseki': ('Džeki.', 'hr')}
# Said in two parts, so that the voice holds the consonant; it is long here though it is written once.
SAID = {'bodza': 'Bod-dza.'}
# What Whisper writes for a syllable, for a word that sounds like another, or for a long consonant that it does not tell from a short one.
HEARD_AS = {'tí': {'ti'}, 'tu': {'tú'}, 'sö': {'ső'}, 'fü': {'fű'}, 'csikk': {'csik'}, 'ín': {'in'}, 'bánja': {'bánya'},
            'esett': {'eset'}, 'kasza': {'kassa'}, 'kassza': {'kasza', 'kassa'}, 'vassal': {'vasal'}, 'őt': {'öt'}, 'tőr': {'tör'}}
# So these pairs are not told apart by Whisper but by the length of the consonant, in ms: a short one has at most, a long one at least this.
SHORT_MS = {'eset': 100, 'épen': 90, 'keten': 90, 'kasza': 130, 'vasal': 120}
LONG_MS = {'esett': 120, 'éppen': 120, 'ketten': 120, 'kassza': 160, 'vassal': 150, 'bodza': 110}
# The voice holds these too short even so: the consonant is played this much slower.
STRETCH = {'bodza': 0.6, 'esett': 0.8, 'kassza': 0.75, 'vassal': 0.75}
# At the end of a word the voice says gy with a hiss. Between vowels it is right, so these are said with a vowel after them, which is
# then cut off. The second is how Whisper's text for it begins. (A ty at the end comes out as "ti", and this does not mend it:
# the lessons have no word that ends in ty.)
BEFORE_VOWEL = {'agy': ('Agya.', 'agy'), 'vagy': ('Vagya.', 'vagy'), 'hagy': ('Hagya.', 'hagy'), 'megy': ('Megye.', 'megy'),
                'meggy': ('Meggye.', 'meggy'), 'nagy': ('Nagya.', 'nagy'), 'egy': ('Egye.', 'egy')}
# In these pairs only the length of the first vowel differs, and the voice says both almost alike: the vowel is brought to this length.
SHORT_VOWEL_MS, LONG_VOWEL_MS = 125, 290
VOWEL_MS = {**dict.fromkeys(['kor', 'öt', 'tör', 'kör', 'hurok', 'szurok', 'szint'], SHORT_VOWEL_MS),
            **dict.fromkeys(['kór', 'őt', 'tőr', 'kőr', 'húrok', 'szúrok', 'színt'], LONG_VOWEL_MS)}
SHORT_VOWELS = 'aeioöuü'
LONG_VOWELS = 'áéíóőúű'
# These can be said alone; the other consonants keep the start of an ö after them.
NOISES = {'s': ('Sö.', 'hu'), 'sz': ('Szö.', 'hu'), 'f': ('Fö.', 'hu'), 'cs': ('Csö.', 'hu'), 'c': ('Cö.', 'hu'), 'z': ('Zö.', 'hu'), 'zs': ('Žir.', 'hr')}
# Said with the start of a vowel after them, but in a language that writes the sound the voice gets right.
FOREIGN_LETTERS = {'dzs': ('Džö.', 'hr')}
VOICED = ('z', 'zs')  # the hum starts before the hiss
SHORT_VOWEL_S = 0.15
AFTER_CONSONANT_S = 0.12
NOISE_S = 0.32


def slug(text: str) -> str:
    return ''.join(MARKS.get(c, c) for c in unicodedata.normalize('NFD', text))


def load_voice(folder: Path) -> sherpa_onnx.OfflineTts:
    files = {name: str(folder / f'{name}.int8.onnx') for name in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')}
    model = sherpa_onnx.OfflineTtsSupertonicModelConfig(
        **files, tts_json=str(folder / 'tts.json'), unicode_indexer=str(folder / 'unicode_indexer.bin'), voice_style=str(folder / 'voice.bin'))
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(supertonic=model, num_threads=4)))


def load_listener(folder: Path) -> sherpa_onnx.OfflineRecognizer:
    return sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=str(folder / 'turbo-encoder.int8.onnx'), decoder=str(folder / 'turbo-decoder.int8.onnx'),
        tokens=str(folder / 'turbo-tokens.txt'), language='hu', num_threads=4)


def speak(voice: sherpa_onnx.OfflineTts, text: str, lang: str = 'hu') -> np.ndarray:
    config = sherpa_onnx.GenerationConfig()
    config.sid, config.speed, config.num_steps, config.extra = SPEAKER, 0.85, 16, {'lang': lang}
    return trim(np.array(voice.generate(text, config).samples, dtype=np.float32))


def trim(audio: np.ndarray) -> np.ndarray:
    """Cuts the silence off both ends; 20 ms before and 60 ms after are kept."""
    level = np.array([np.sqrt(np.mean(audio[i:i + STEP] ** 2)) for i in range(0, len(audio) - STEP, STEP)])
    loud = np.nonzero(level > level.max() * 0.02)[0]
    return audio[max(0, loud[0] - 2) * STEP:(loud[-1] + 7) * STEP]


def noise_frames(audio: np.ndarray) -> np.ndarray:
    """Per STEP: is it the hiss of a consonant (a good part of the sound above 2 kHz) and not a vowel or silence."""
    size = 3 * STEP
    frames = np.array([audio[i:i + size] for i in range(0, len(audio) - size, STEP)])
    power = np.abs(np.fft.rfft(frames * np.hanning(size))) ** 2
    high = power[:, int(2000 * size / RATE):].sum(1) / (power.sum(1) + 1e-9)
    level = np.sqrt((frames ** 2).mean(1))
    return (high > 0.25) & (level > level.max() * 0.03)


def longest_run(flags: np.ndarray) -> tuple[int, int]:
    best, start = (0, 0), None
    for i, flag in enumerate([*flags, False]):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            best, start = max(best, (start, i), key=lambda run: run[1] - run[0]), None
    return best


def vowel_start(audio: np.ndarray) -> int:
    size = 3 * STEP
    level = np.array([np.sqrt(np.mean(audio[i:i + size] ** 2)) for i in range(0, len(audio) - size, STEP)])
    return int(np.argmax((level > level.max() * 0.5) & ~noise_frames(audio))) * STEP


def sound(voice: sherpa_onnx.OfflineTts, letter: str) -> tuple[np.ndarray, float]:
    """The sound of a letter, and how much ffmpeg has to slow it down."""
    if letter in LONG_VOWELS:
        return speak(voice, letter.upper() + '.'), 1
    if letter in SHORT_VOWELS:
        audio = speak(voice, letter.upper() + '.')
        return audio[:vowel_start(audio) + int(SHORT_VOWEL_S * RATE)], 1
    if letter not in NOISES:
        audio = speak(voice, *FOREIGN_LETTERS.get(letter, (letter.capitalize() + 'ö.', 'hu')))
        return audio[:vowel_start(audio) + int(AFTER_CONSONANT_S * RATE)], 1
    audio = speak(voice, *NOISES[letter])
    start, end = longest_run(noise_frames(audio))
    cut = audio[(1 if letter in VOICED else start) * STEP:(end + 1) * STEP]
    return cut, min(1, max(0.6, len(cut) / RATE / NOISE_S))


def consonant(audio: np.ndarray) -> tuple[int, int]:
    """The consonant in the middle of a word, in STEPs: the longest stretch that is quiet or hisses, away from both ends."""
    size = 3 * STEP
    level = np.array([np.sqrt(np.mean(audio[i:i + size] ** 2)) for i in range(0, len(audio) - size, STEP)])
    flags = noise_frames(audio) | (level < level.max() * 0.2)
    edge = len(flags) // 5
    flags[:edge] = flags[-edge:] = False
    return longest_run(flags)


def good_length(word: str, audio: np.ndarray) -> bool:
    start, end = consonant(audio)
    return LONG_MS.get(word, 0) <= (end - start) * 10 <= SHORT_MS.get(word, 10_000)


def slower(audio: np.ndarray, start: int, end: int, tempo: float) -> np.ndarray:
    """The same sound with one part of it slowed down, at the same pitch."""
    graph = (f'[0]atrim=end_sample={start},asetpts=PTS-STARTPTS[a];[0]atrim={start / RATE}:{end / RATE},asetpts=PTS-STARTPTS,atempo={tempo}[b];'
             f'[0]atrim=start_sample={end},asetpts=PTS-STARTPTS[c];[a][b]acrossfade=d=0.006[ab];[ab][c]acrossfade=d=0.006')
    raw = ['-f', 'f32le', '-ar', str(RATE), '-ac', '1']
    done = subprocess.run(['ffmpeg', '-loglevel', 'error', *raw, '-i', '-', '-filter_complex', graph, *raw, '-'], input=audio.astype('<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(done.stdout, dtype='<f4')


def levels(audio: np.ndarray, low: int, high: int) -> np.ndarray:
    """Per half STEP: how loud the sound is between two frequencies, smoothed."""
    size = 3 * STEP
    frames = np.array([audio[i:i + size] for i in range(0, len(audio) - size, STEP // 2)])
    power = np.abs(np.fft.rfft(frames * np.hanning(size))) ** 2
    return np.convolve(np.sqrt(power[:, low * size // RATE:high * size // RATE].sum(1)), np.ones(5) / 5, 'same')


def first_vowel(audio: np.ndarray, nasal: bool) -> tuple[int, int]:
    """Where the first vowel is, in samples. It ends where the voice stops, at the dip of a tapped r, or where an n dulls it."""
    voice, bright, hiss = levels(audio, 150, 4000), levels(audio, 1200, 5000), levels(audio, 4000, 16000)
    loud = (voice > voice.max() * 0.35) & (hiss < voice * 0.6)
    start = next((i for i in range(len(loud) - 16) if loud[i:i + 16].all()), 0)
    end = start + 14
    while end < len(loud) - 1 and loud[end]:
        dip = voice[end] < 0.72 * voice[start:end].max() and voice[end] < 0.8 * voice[end:end + 12].max()
        dull = nasal and bright[end:end + 8].max() < 0.4 * bright[start + 4:end].max()
        if dip or dull:
            break
        end += 1
    return (start + 2) * (STEP // 2), (end + 2) * (STEP // 2)


def without_last_vowel(audio: np.ndarray) -> np.ndarray:
    """Ends a word just after its last consonant opens, with silence after it."""
    level = levels(audio, 100, 4000)
    level /= level.max()
    last = np.nonzero(level > 0.3)[0][-1]
    before = max(0, last - 70)
    closed = before + int(np.argmin(level[before:last - 15]))
    opens = closed + int(np.argmax(level[closed:last + 1] >= 0.5 * level[closed:last + 1].max()))
    fade = RATE // 20
    audio = audio[:(opens + 2) * (STEP // 2) + fade].copy()
    audio[-fade:] *= np.linspace(1, 0, fade) ** 2
    return np.concatenate([audio, np.zeros(RATE // 20, dtype=np.float32)])


def heard(listener: sherpa_onnx.OfflineRecognizer, takes: list[np.ndarray]) -> list[str]:
    stream = listener.create_stream()
    stream.accept_waveform(RATE, np.concatenate([part for take in takes for part in (take, np.zeros(int(0.7 * RATE), dtype=np.float32))]))
    listener.decode_stream(stream)
    return re.findall(r'\w+', stream.result.text.lower())


def save(name: str, audio: np.ndarray, tempo: float = 1) -> None:
    audio = audio.copy()
    rise, fall = min(len(audio) // 4, RATE // 200), min(len(audio) // 4, RATE // 30)
    audio[:rise] *= np.linspace(0, 1, rise)
    audio[-fall:] *= np.linspace(1, 0, fall)
    audio *= 0.8 / np.abs(audio).max()
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', f'atempo={tempo}',
                    '-map_metadata', '-1', '-b:a', '64k', str(OUT / f'{name}.mp3')], input=audio.astype('<f4').tobytes(), check=True)


def main() -> None:
    voice = load_voice(Path(sys.argv[1]))
    listener = load_listener(Path(sys.argv[2]))
    course = json.loads((ROOT / 'data/grammar/sounds-hu.json').read_text('utf-8'))
    # the steps of a word that is read together (h, hé, hét) are recorded like words, except the first, which is a letter
    steps = {step for lesson in course['lessons'] for word in lesson['blend'] for step in word[1:]}
    words = sorted(steps | set(course['words']))
    letters = sorted(course['letters'])
    OUT.mkdir(parents=True, exist_ok=True)
    missing = [w for w in words if not (OUT / f'w-{slug(w)}.mp3').exists()]
    for word in [w for w in missing if w in FOREIGN]:
        save(f'w-{slug(word)}', speak(voice, *FOREIGN[word]))
    todo = [w for w in missing if w not in FOREIGN and w not in BEFORE_VOWEL]
    # Whisper knows a word better among others, so the words that are left are heard after a few that it has got right.
    clear = [speak(voice, word) for word in ('Kor.', 'Anya.', 'Nyár.')]
    for word in [w for w in missing if w in BEFORE_VOWEL]:
        said, sounds = BEFORE_VOWEL[word]
        takes = (speak(voice, said) for _ in range(TRIES))
        take = next((t for t in takes if ''.join(heard(listener, [*clear, t])[len(clear):]).startswith(sounds)), None)
        if take is None:
            todo.append(word)
        else:
            save(f'w-{slug(word)}', without_last_vowel(take), 0.9)
    for _ in range(TRIES):
        wrong = []
        for i in range(0, len(todo), BATCH):
            batch = todo[i:i + BATCH]
            takes = [speak(voice, SAID.get(word, word.capitalize() + '.')) for word in batch]
            text = heard(listener, clear + takes)[len(clear):]
            if len(text) != len(batch):  # it left one out: hear them one by one
                text = [''.join(heard(listener, [*clear, take])[len(clear):]) for take in takes]
            for n, (word, take) in enumerate(zip(batch, takes)):
                if text[n] in {word} | HEARD_AS.get(word, set()) and good_length(word, take):
                    if word in STRETCH:
                        start, end = consonant(take)
                        take = slower(take, start * STEP, (end + 1) * STEP, STRETCH[word])
                    if word in VOWEL_MS:
                        start, end = first_vowel(take, 'n' in word)
                        print(word, 'vowel ms', (end - start) * 1000 // RATE)
                        take = slower(take, start, end, max(0.5, (end - start) * 1000 / RATE / VOWEL_MS[word]))
                    save(f'w-{slug(word)}', take)
                else:
                    wrong.append(word)
            print(batch, '->', text, flush=True)
        todo = wrong
        if not todo:
            break
    for letter in letters:
        if not (OUT / f'l-{slug(letter)}.mp3').exists():
            save(f'l-{slug(letter)}', *sound(voice, letter))
    names = [f'w-{slug(w)}' for w in words] + [f'l-{slug(l)}' for l in letters]
    table = ''.join(f"  '{n}': () => require('../assets/letter-sounds/{n}.mp3'),\n" for n in names)
    (ROOT / 'lib/letterSoundFiles.ts').write_text(
        '// Generated by scripts/letter-sounds.py. Metro needs the literal paths.\n'
        f'export const LETTER_SOUND_FILES: Record<string, () => number> = {{\n{table}}};\n', 'utf-8', newline='\n')
    if todo:
        sys.exit(f'never heard right, no file made: {todo}')


main()
