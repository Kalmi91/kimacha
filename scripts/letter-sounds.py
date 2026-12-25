"""Makes the recordings of the sound lessons of one language (data/grammar/sounds-<lang>.json) as bundled mp3 files and the
table of them (lib/letterSoundFiles*.ts). The voice is Supertonic 3; Whisper listens to every word, and a word that it hears
as something else is made again, so a take that says the wrong word is not kept.

    pip install sherpa-onnx numpy     (and ffmpeg)
    python scripts/letter-sounds.py <hu|es|de|en> <sherpa-onnx-supertonic-3-tts-int8 folder> <sherpa-onnx-whisper-turbo folder>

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

LANG = sys.argv[1]
ROOT = Path(__file__).resolve().parent.parent
FOLDER = 'letter-sounds' if LANG == 'hu' else f'letter-sounds/{LANG}'
OUT = ROOT / 'assets' / FOLDER
MARKS = {'\u0301': '1', '\u0308': '2', '\u030b': '3', '\u0303': '4', 'ß': '5'}
RATE = 44100
STEP = RATE // 100
SPEAKER = 0
TRIES = 8
BATCH = 8

SHORT_VOWEL_S = 0.15
AFTER_CONSONANT_S = 0.12
NOISE_S = 0.32

# How a letter is made: a text that the voice says (in another language, where the voice gets the sound right only there), and
# what is kept of it. WHOLE: all of it. VOWEL: a short vowel. START: a consonant with the start of the vowel after it, for the
# ones that cannot be said alone. NOISE: only the hiss. HUM: the hiss and the voice before it.
WHOLE, VOWEL, START, NOISE, HUM = 'whole', 'vowel', 'start', 'noise', 'hum'


def recipes(kept: str, texts: str, lang: str = LANG) -> dict[str, tuple[str, str, str]]:
    """'b=Be c,k=Ke' -> the recipe of every letter named."""
    pairs = (item.split('=') for item in texts.split())
    return {letter: (f'{text}.', lang, kept) for names, text in pairs for letter in names.split(',')}


LETTERS = {
    'hu': recipes(WHOLE, 'á=Á é=É í=Í ó=Ó ő=Ő ú=Ú ű=Ű') | recipes(VOWEL, 'a=A e=E i=I o=O ö=Ö u=U ü=Ü')
    | recipes(NOISE, 's=Sö sz=Szö f=Fö cs=Csö c=Cö') | recipes(HUM, 'z=Zö') | recipes(HUM, 'zs=Žir', 'hr') | recipes(START, 'dzs=Džö', 'hr')
    | recipes(START, ' '.join(f'{c}={c.capitalize()}ö' for c in 'b d dz g gy h j k l ly m n ny p r t ty v'.split())),
    'es': recipes(WHOLE, 'á=Á é=É í=Í ó=Ó ú=Ú ie=Ye ue=Ue ia=Ya ai=Ay ei=Ey au=Au ce=Se ci=Si ge=Je gi=Ji gü=Güe r=Ere rr=Rre') | recipes(VOWEL, 'a=A e=E i=I o=O u=U')
    | recipes(NOISE, 'ch=Che f=Fe j=Je s,z=Se') | recipes(START, 'b,v=Be c,k,qu=Que d=De g,gu=Gue l=Le ll,y=Ye m=Me n=Ne ñ=Ñe p=Pe t=Te'),
    'de': recipes(WHOLE, 'a,ah=A e,eh=E i,ie=I o,oh=O u=U ä=Ä ö=Ö ü=Ü ei=Ei eu,äu=Eu au=Au ng=Ang nk=Ank')
    | recipes(NOISE, 'ch=Ich f,ff,v=Fe sch=Sche ss,ß=Heiß z=Ze') | recipes(HUM, 's=Se')
    | recipes(START, 'b=Be d=De g=Ge h=He j=Je k,ck=Ke l,ll=Le m,mm=Me n,nn=Ne p=Pe pf=Pfe qu=Que r=Re sp=Spe st=Ste t,tt=Te w=We'),
    'en': recipes(WHOLE, 'a_e,ai,ay=Ay i_e,igh=Eye o_e,oa=Oh u_e=You ee,ea=E oo=Ooh ar=Are or=Or er,ir,ur=Er ng=Ing nk=Ink') | recipes(VOWEL, 'a=Add e=Ed i=It o=Odd u=Up')
    | recipes(NOISE, 'ch=Chuh f=Fuh s=Suh sh=Shuh') | recipes(HUM, 'z=Zuh')
    | recipes(START, 'b=Buh c,ck,k=Kuh d=Duh g=Guh h=Huh j=Juh kn,n=Nuh l=Luh m=Muh p=Puh qu=Quick r,wr=Ruh t=Tuh th=Thin v=Vuh w,wh=Wuh y=Yuh'),
}[LANG]

# In Hungarian the voice says "zs" as "s", so words with it are spoken in a language that writes the same sounds as ž.
FOREIGN = {'hu': {'zseb': ('Žeb.', 'hr'), 'zsír': ('Žír.', 'sk'), 'dzsem': ('Džem.', 'hr'), 'dzseki': ('Džeki.', 'hr')}}.get(LANG, {})
# Said in two parts, so that the voice holds the consonant; it is long here though it is written once.
SAID = {'hu': {'bodza': 'Bod-dza.'}}.get(LANG, {})
# What Whisper may write for a word: a syllable as the nearest real word, another spelling of the same sound, a number.
HEARD_AS = {
    'hu': {'tí': 'ti', 'tu': 'tú', 'sö': 'ső', 'fü': 'fű', 'csikk': 'csik', 'ín': 'in', 'bánja': 'bánya', 'esett': 'eset', 'kasza': 'kassa', 'kassza': 'kasza kassa', 'vassal': 'vasal', 'őt': 'öt', 'tőr': 'tör'},
    'es': {'ba': 'va', 'kínder': 'kinder', 'lla': 'ya', 'ola': 'hola', 'vez': 'ves bes'},
    'de': {'Bah': 'ba bar', 'kam': 'kamm', 'Bie': 'bi', 'Bu': 'buh', 'Lehre': 'leere', 'Na': 'nah', 'Schu': 'schuh', 'Va': 'fa fahr', 'Wei': 'weih', 'Wahl': 'wal', 'ro': 'roh', 'vie': 'vieh fi',
           'zwei': '2', 'drei': '3', 'vier': '4', 'fünf': '5', 'acht': '8', 'neun': '9', 'zehn': '10'},
    'en': {'ate': '8 eight', 'berry': 'bury', 'feet': 'feat', 'high': 'hi', 'in': 'inn', 'knit': 'nit', 'meat': 'meet', 'night': 'knight', 'nose': 'knows', 'not': 'knot',
           'plane': 'plain', 'rain': 'reign rein', 'red': 'read', 'right': 'write', 'road': 'rode', 'sail': 'sale', 'sell': 'cell', 'sink': 'sync', 'sun': 'son',
           'tea': 'tee', 'wait': 'weight', 'white': 'wight', 'wine': 'whine', 'write': 'right',
           'three': '3', 'five': '5', 'six': '6', 'seven': '7', 'nine': '9', 'ten': '10'},
}[LANG]
# So these pairs are not told apart by Whisper but by the length of the consonant, in ms: a short one has at most, a long one at least this.
SHORT_MS = {'eset': 100, 'épen': 90, 'keten': 90, 'kasza': 130, 'vasal': 120}
LONG_MS = {'esett': 120, 'éppen': 120, 'ketten': 120, 'kassza': 160, 'vassal': 150, 'bodza': 110}
# The voice holds these too short even so: the consonant is played this much slower.
STRETCH = {'bodza': 0.6, 'esett': 0.8, 'kassza': 0.75, 'vassal': 0.75}
# German pairs where only the length of the vowel differs, or mostly that. In ms: a short one has at most, a long one at least this.
VOWEL_AT_MOST_MS = {'Wall': 160, 'Kamm': 120}
VOWEL_AT_LEAST_MS = {'Wahl': 210, 'kam': 170, 'Ofen': 90}
STRETCH_VOWEL = {'Ofen': 0.55}
# At the end of a word the voice says gy with a hiss. Between vowels it is right, so these are said with a vowel after them, which is
# then cut off. The second is how Whisper's text for it begins. (A ty at the end comes out as "ti", and this does not mend it:
# the lessons have no word that ends in ty.)
BEFORE_VOWEL = {'agy': ('Agya.', 'agy'), 'vagy': ('Vagya.', 'vagy'), 'hagy': ('Hagya.', 'hagy'), 'megy': ('Megye.', 'megy'),
                'meggy': ('Meggye.', 'meggy'), 'nagy': ('Nagya.', 'nagy'), 'egy': ('Egye.', 'egy')} if LANG == 'hu' else {}
# In these pairs only the length of the first vowel differs, and the voice says both almost alike: the vowel is brought to this length.
SHORT_VOWEL_MS, LONG_VOWEL_MS = 125, 290
VOWEL_MS = {**dict.fromkeys(['kor', 'öt', 'tör', 'kör', 'hurok', 'szurok', 'szint'], SHORT_VOWEL_MS),
            **dict.fromkeys(['kór', 'őt', 'tőr', 'kőr', 'húrok', 'szúrok', 'színt'], LONG_VOWEL_MS)} if LANG == 'hu' else {}
# Whisper knows a word better among others, so the words are heard after a few that it has got right.
CLEAR = {'hu': 'Kor Anya Nyár', 'es': 'Casa Perro Verde', 'de': 'Garten Blume Lampe', 'en': 'Garden Table Window'}[LANG].split()


def spoken(word: str) -> str:
    """What the voice is given for a word. In Latin America z and a c before e or i are an s, but the voice may say them as in Spain."""
    return f"{re.sub('z|c(?=[eiéí])', 's', word) if LANG == 'es' else word}.".capitalize()


def slug(text: str) -> str:
    return ''.join(MARKS.get(c, c) for c in unicodedata.normalize('NFD', text.lower()))


def load_voice(folder: Path) -> sherpa_onnx.OfflineTts:
    files = {name: str(folder / f'{name}.int8.onnx') for name in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')}
    model = sherpa_onnx.OfflineTtsSupertonicModelConfig(
        **files, tts_json=str(folder / 'tts.json'), unicode_indexer=str(folder / 'unicode_indexer.bin'), voice_style=str(folder / 'voice.bin'))
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(supertonic=model, num_threads=4)))


def load_listener(folder: Path) -> sherpa_onnx.OfflineRecognizer:
    return sherpa_onnx.OfflineRecognizer.from_whisper(
        encoder=str(folder / 'turbo-encoder.int8.onnx'), decoder=str(folder / 'turbo-decoder.int8.onnx'),
        tokens=str(folder / 'turbo-tokens.txt'), language=LANG, num_threads=4)


def speak(voice: sherpa_onnx.OfflineTts, text: str, lang: str = LANG) -> np.ndarray:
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


def sound(voice: sherpa_onnx.OfflineTts, text: str, lang: str, kept: str) -> tuple[np.ndarray, float]:
    """The sound of a letter, and how much ffmpeg has to slow it down."""
    audio = speak(voice, text, lang)
    if kept == WHOLE:
        return audio, 1
    if kept in (VOWEL, START):
        return audio[:vowel_start(audio) + int((SHORT_VOWEL_S if kept == VOWEL else AFTER_CONSONANT_S) * RATE)], 1
    start, end = longest_run(noise_frames(audio))
    cut = audio[(1 if kept == HUM else start) * STEP:(end + 1) * STEP]
    return cut, min(1, max(0.6, len(cut) / RATE / NOISE_S))


def consonant(audio: np.ndarray) -> tuple[int, int]:
    """The consonant in the middle of a word, in STEPs: the longest stretch that is quiet or hisses, away from both ends."""
    size = 3 * STEP
    level = np.array([np.sqrt(np.mean(audio[i:i + size] ** 2)) for i in range(0, len(audio) - size, STEP)])
    flags = noise_frames(audio) | (level < level.max() * 0.2)
    edge = len(flags) // 5
    flags[:edge] = flags[-edge:] = False
    return longest_run(flags)


def vowel(audio: np.ndarray) -> tuple[int, int]:
    """The main vowel of a word, in STEPs: the longest stretch that is loud between 600 and 3000 Hz, where l, m and n are weak."""
    size = 3 * STEP
    frames = np.array([audio[i:i + size] for i in range(0, len(audio) - size, STEP)])
    power = np.abs(np.fft.rfft(frames * np.hanning(size))) ** 2
    middle = power[:, 600 * size // RATE:3000 * size // RATE].sum(1)
    return longest_run((middle > middle.max() * 0.08) & ~noise_frames(audio))


def good_length(word: str, audio: np.ndarray) -> bool:
    start, end = consonant(audio)
    first, last = vowel(audio)
    return (LONG_MS.get(word, 0) <= (end - start) * 10 <= SHORT_MS.get(word, 10_000)
            and VOWEL_AT_LEAST_MS.get(word, 0) <= (last - first) * 10 <= VOWEL_AT_MOST_MS.get(word, 10_000))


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
    voice = load_voice(Path(sys.argv[2]))
    listener = load_listener(Path(sys.argv[3]))
    course = json.loads((ROOT / f'data/grammar/sounds-{LANG}.json').read_text('utf-8'))
    # the steps of a word that is read together (h, hé, hét) are recorded like words, except the first, which is a letter
    steps = {step for lesson in course['lessons'] for word in lesson['blend'] for step in word[1:]}
    words = sorted(steps | set(course['words']))
    letters = sorted(letter for letter, about in course['letters'].items() if 'say' not in about)
    OUT.mkdir(parents=True, exist_ok=True)
    missing = [w for w in words if not (OUT / f'w-{slug(w)}.mp3').exists()]
    for word in [w for w in missing if w in FOREIGN]:
        save(f'w-{slug(word)}', speak(voice, *FOREIGN[word]))
    todo = [w for w in missing if w not in FOREIGN and w not in BEFORE_VOWEL]
    clear = [speak(voice, f'{word}.') for word in CLEAR]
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
            takes = [speak(voice, SAID.get(word, spoken(word))) for word in batch]
            text = heard(listener, clear + takes)[len(clear):]
            if len(text) != len(batch):  # it left one out: hear them one by one
                text = [''.join(heard(listener, [*clear, take])[len(clear):]) for take in takes]
            for n, (word, take) in enumerate(zip(batch, takes)):
                if text[n] in (word.lower(), spoken(word)[:-1].lower(), *HEARD_AS.get(word, '').split()) and good_length(word, take):
                    if word in STRETCH or word in STRETCH_VOWEL:
                        start, end = consonant(take) if word in STRETCH else vowel(take)
                        take = slower(take, start * STEP, (end + 1) * STEP, STRETCH.get(word) or STRETCH_VOWEL[word])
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
    made = {}  # letters that sound the same get the same recording
    for letter in letters:
        if not (OUT / f'l-{slug(letter)}.mp3').exists():
            recipe = LETTERS[letter]
            made[recipe] = made.get(recipe) or sound(voice, *recipe)
            save(f'l-{slug(letter)}', *made[recipe])
    names = [f'w-{slug(w)}' for w in words] + [f'l-{slug(l)}' for l in letters]
    table = ''.join(f"  '{n}': () => require('../assets/{FOLDER}/{n}.mp3'),\n" for n in names)
    (ROOT / f"lib/letterSoundFiles{'' if LANG == 'hu' else LANG.capitalize()}.ts").write_text(
        '// Generated by scripts/letter-sounds.py. Metro needs the literal paths.\n'
        f'export const LETTER_SOUND_FILES: Record<string, () => number> = {{\n{table}}};\n', 'utf-8', newline='\n')
    if todo:
        sys.exit(f'never heard right, no file made: {todo}')


main()
