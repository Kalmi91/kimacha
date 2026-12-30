#!/usr/bin/env python
"""Kimacha web audio: pre-generated clips for the web build, packed into a few big static files.

Run it with the venv that has sherpa_onnx + soundfile + numpy, always isolated, from the repo root:
  <venv>\\Scripts\\python.exe -I -X utf8 scripts\\web-audio.py <command>

Commands:
  selftest                      hash/check test vectors + a pack/index round trip in a temp dir (no audio)
  count                         unique texts per language (A0-A2 screens), characters, recorded/missing per es/en voice
  gen --lang hu --models DIR [--shard I/N] [--limit N] [--threads 1] [--listener DIR]
                                Supertonic 3 clips into STORE/clips/hu/supertonic/ (resumable). --listener = the folder of
                                sherpa-onnx-whisper-turbo: a clip it hears wrong is said again, the best of 3 is kept
  recheck [--drop]              lists the Hungarian clips that say an s as sz; --drop moves them aside, so that gen makes them again
  gen --lang de --models DIR [--shard I/N] [--limit N] [--threads 1] [--gain 1.0]
                                Piper clips into STORE/clips/<lang>/<voice>/<name>.mp3 (resumable)
  gen --lang es|en [--shard I/N] [--limit N] [--threads 1]
                                the es/en texts that no Kokoro pack has yet, both voices (f, m), with tts-pack.py's
                                synthesis and sentence-pack encoding, into STORE/clips/kokoro/work/<lang>/<g>/<hash>.mp3
                                (names: tp.assign_files over all web keys, so they do not depend on what is missing;
                                needs TTS_PACK_HOME for the Kokoro model; --limit = missing texts per voice)
  build [--voices es-f,es-m,en-f,en-m,hu-x,de-x] [--pack-kb 192]
                                packs + indexes + manifest into STORE/out/audio (swapped in only when all voices are done)
  verify [--sample 200]         reads STORE/out/audio like the web client and decodes a random sample per voice

STORE = env KIMACHA_WEB_AUDIO_DIR, default <repo root>/../_work/web-audio.
Voices: es/en are the Kokoro clips of scripts/tts-pack.py (words + sentences), hu is Supertonic 3 (Piper swallows
sounds in short texts: "az apa" came out as "a apa"), de is Piper Thorsten. The hu index also holds the explanations of the
Hungarian lessons' read-aloud (en, es) in the same voice, so that one person reads the whole text.

What the site serves at /audio/ (the reader is lib/webVoices.ts):
  manifest.json           {"v": 1, "voices": {"es": {"f": "es-f.<hash8>.idx", "m": "es-m.<hash8>.idx"}, ...}}
                          hu and de have one voice: the same index under f and m.
  <dir>.<hash8>.idx       little-endian: "KWA1", uint32 packCount, uint32 entryCount,
                          packCount x (uint32 nameHash, uint32 count),
                          entryCount x (uint32 hash, uint32 check, uint32 length) in pack order.
  <dir>/<seq4>-<nameHash 8 hex>.mp3
                          a pack: whole mp3 clips, byte after byte, in learning order. The offset of a clip is the
                          sum of the lengths before it in its pack. nameHash and <hash8> are the first 8 hex digits
                          of the SHA-256 of the file, so a changed file gets a new name.
  key   = text.strip(), NFC (make_key of tts-pack.py, packKey of lib/neuralVoices.ts)
  hash  = FNV-1a 32 over the UTF-8 bytes of the key
  check = h = 31 * h + c (mod 2^32) over the UTF-16 code units of the key; tells apart two keys that share a hash.
Limits of the free hosting (Cloudflare Workers, checked 2026-11-29): 25 MiB per file, 20,000 files per version.
"""
import argparse
import hashlib
import importlib.util
import io
import json
import os
import random
import re
import shutil
import struct
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("ttspack", ROOT / "scripts" / "tts-pack.py")
tp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tp)

STORE = Path(os.environ.get("KIMACHA_WEB_AUDIO_DIR", str(ROOT.parent / "_work" / "web-audio")))
DATA = ROOT / "data"
LEVELS = ("a0", "a1", "a2")
LANGS = ("es", "en", "hu", "de")
# deck id, folder
DECKS = (
    ("open", "data/words-open"),
    ("en", "data/words/en"),
    ("hu", "data/words/hu"),
    ("de", "data/words/de"),
)
# voice dir -> (lang, gender); hu/de have one voice, listed under f and m
VOICES = {"es-f": ("es", "f"), "es-m": ("es", "m"), "en-f": ("en", "f"), "en-m": ("en", "m"), "hu-x": ("hu", "x"), "de-x": ("de", "x")}
PIPER = {
    "de": ("thorsten", "vits-piper-de_DE-thorsten-medium-int8"),
}
SUPERTONIC = {"hu": ("supertonic", "sherpa-onnx-supertonic-3-tts-int8-2026-05-11")}
ONE_VOICE = {**SUPERTONIC, **PIPER}
MAX_PACK = 24 * 1048576
MAX_FILES = 15000
MIN_DUR = 0.08
MIN_PEAK = 0.05


# ---------------------------------------------------------------- collector (1:1 with wa_collect.py)

def rj(p: Path):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return None


def bare_noun(word: str) -> str:
    """The noun as a grammar lesson's bubble says it, without its article (components/grammar/LessonGloss.tsx)."""
    return re.sub(r"^az? (?=[^\W\d_])", "", word)


def collect():
    """Returns units: list of {"id", "src", "items": [(lang, key, kind)]} in learning order."""
    units = []
    notes = {}

    def unit(uid, src):
        u = {"id": uid, "src": src, "items": []}
        units.append(u)
        return u

    def put(u, lang, text, kind):
        if lang in LANGS and isinstance(text, str) and any(ch.isalnum() for ch in text) and tp.make_key(text):
            u["items"].append((lang, tp.make_key(text), kind))

    def put_word(u, lang, text):
        if not isinstance(text, str):
            return
        put(u, lang, text, "word")
        for alt in tp.pcic_alternatives(text):
            put(u, lang, alt, "word")

    chunks = rj(DATA / "sentences" / "chunks.json") or {}
    # the two modes of the Sentences tab (lib/sentenceGrow.ts, lib/sentenceTalk.ts): the Spanish sentence and the English shown for it
    # (at B1 the other correct Spanish orders stand after the first one, which is the one shown and said)
    grow = {**(rj(DATA / "sentences" / "grow.json") or {}), **(rj(DATA / "sentences" / "grow-b1.json") or {})}
    talks = (rj(DATA / "sentences" / "talks.json") or []) + (rj(DATA / "sentences" / "talks-b1.json") or [])
    card_level = {}
    # ---- decks ----
    for deck, rel in DECKS:
        for lvl in LEVELS:
            cards = rj(ROOT / rel / f"{lvl}.json")
            if not isinstance(cards, list):
                continue
            gloss = {}
            for gl in ("hu", "de"):
                g = rj(ROOT / rel / f"gloss-{gl}" / f"{lvl}.json")
                if isinstance(g, list):
                    gloss[gl] = {x.get("k"): x for x in g if isinstance(x, dict)}
                elif isinstance(g, dict):
                    gloss[gl] = g
            notes.setdefault("gloss", {})[f"{deck}/{lvl}"] = {k: len(v) for k, v in gloss.items()}
            for i, c in enumerate(cards):
                if not isinstance(c, dict):
                    continue
                if deck == "en" and c.get("vosotros"):
                    continue
                ck = f"o{c.get('order')}" if deck == "open" else str(c.get("id"))
                u = unit(f"deck/{deck}/{lvl}/{i:05d}", f"deck-{deck}")
                for lang in LANGS:
                    w = c.get(lang)
                    s = c.get(f"sentence_{lang}")
                    if w is None and lang in gloss:
                        gx = gloss[lang].get(ck) or gloss[lang].get(c.get("id")) or gloss[lang].get(c.get("order"))
                        if isinstance(gx, dict):
                            w = gx.get(lang)
                            s = s or gx.get(f"sentence_{lang}")
                            notes["gloss_hit"] = notes.get("gloss_hit", 0) + 1
                        else:
                            notes["gloss_miss"] = notes.get("gloss_miss", 0) + 1
                    put_word(u, lang, w)
                    if deck == "hu" and lang == "hu" and isinstance(w, str):
                        put(u, lang, bare_noun(w), "word")
                    put(u, lang, s, "sentence")
                if deck == "open":
                    card_level[ck] = lvl
                    for p in chunks.get(ck) or []:
                        for lang in ("es", "en"):
                            put(u, lang, p.get(lang), "chunk")
                    for es, en in grow.pop(ck, None) or []:
                        put(u, "es", es.split(" / ")[0], "chunk")
                        put(u, "en", en.split(" / ")[0], "chunk")
    # the B1 cards themselves are not recorded, their growing sentences are
    for ck, steps in grow.items():
        u = unit(f"grow/es/{ck}", "sentence-grow")
        for es, en in steps:
            put(u, "es", es.split(" / ")[0], "chunk")
            put(u, "en", en.split(" / ")[0], "chunk")
    # ---- conversations of the Sentences tab ----
    for talk in talks:
        u = unit(f"talk/es/{talk['id']}", "sentence-talks")
        for turn in talk["turns"]:
            for es, en in turn["lines"]:
                put(u, "es", es.split(" / ")[0], "sentence")
                put(u, "en", en.split(" / ")[0], "sentence")
    # the grammar pairs of the running sentences (lib/sentenceGrammar.ts)
    u = unit("sentence-grammar/es", "sentence-grammar")
    for topic in (rj(DATA / "sentences" / "grammar-es.json") or {}).values():
        for rows in topic["sides"].values():
            for es, en in rows:
                put(u, "es", es.split(" / ")[0], "sentence")
                put(u, "en", en.split(" / ")[0], "sentence")
    # asked after a mistake in either mode (lib/sentenceSimilar.ts)
    u = unit("similar/es", "sentence-similar")
    for es, en in rj(DATA / "sentences" / "similar.json") or []:
        put(u, "es", es, "sentence")
        put(u, "en", en.split(" / ")[0], "sentence")
    # the same two modes in Hungarian, from English and from Spanish (lib/sentenceSet.ts): the first of the alternatives is shown and said
    u = unit("modes/hu", "sentence-modes-hu")
    rows = [r for name in ("grow-hu.json", "grow-hu-b1.json") for steps in (rj(DATA / "sentences" / name) or {}).values() for r in steps]
    rows += [r for name in ("talks-hu.json", "talks-hu-b1.json") for talk in rj(DATA / "sentences" / name) or [] for turn in talk["turns"] for r in turn["lines"]]
    # " ~ " stands between the Hungarian parts that may change places: it is not shown or said
    for row in rows:
        for lang, text in zip(("hu", "en", "es"), row):
            put(u, lang, text.split(" / ")[0].replace(" ~ ", " "), "sentence")
    # and in German and English, from each of the other languages: one text in four languages; ' /+ ' starts more answers
    u = unit("modes/de-en", "sentence-modes-de-en")
    shared = rj(DATA / "sentences" / "modes-de-en.json") or {"grow": [], "talks": []}
    words = rj(DATA / "sentences" / "modes-de-en-words.json") or {"grow": []}
    for row in [r for g in shared["grow"] + words["grow"] for r in g["rows"]] + [r for talk in shared["talks"] for turn in talk["turns"] for r in turn]:
        for lang, text in zip(("de", "en", "hu", "es"), row):
            put(u, lang, text.split(" / ")[0].split(" /+ ")[0], "sentence")
    # ---- reading stories ----
    for fname, lang in (("stories.json", "es"), ("stories-en.json", "en"), ("stories-hu.json", "hu"), ("stories-de.json", "de")):
        for story in rj(DATA / "practice" / fname) or []:
            if str(story.get("level", "")).lower() not in LEVELS:
                continue
            u = unit(f"story/{lang}/{story.get('id')}", "reading-stories")
            for s in story.get("sentences", []):
                put(u, lang, s.get(lang), "sentence")
    # ---- speak tab stories ----
    for story in rj(DATA / "speech" / "stories.json") or []:
        lang = story.get("target")
        if lang not in LANGS or str(story.get("level", "")).lower() not in LEVELS:
            continue
        u = unit(f"speech/{lang}/{story.get('id')}", "speech-stories")
        turns = {t.get("id"): t for t in story.get("turns", [])}
        for w in story.get("words", []):
            put(u, lang, w.get(lang), "word")
        for t in turns.values():
            put(u, lang, t.get(lang), "sentence")
            for b in t.get("branches", []):
                for x in b.get("say", []):
                    if isinstance(x.get(lang), str):
                        put(u, lang, re.sub(r"_{3}", "", x[lang]).strip(), "sentence")
                reply = (b.get("reply") or {}).get(lang)
                put(u, lang, reply, "sentence")
                nxt = turns.get(b.get("next"))
                if reply and nxt and not b.get("back") and not nxt.get("recall"):
                    put(u, lang, f"{reply} {nxt.get(lang)}", "sentence")
    # ---- situations ----
    for fname in ("situations.json", "situations-de.json"):
        for sit in rj(DATA / "practice" / fname) or []:
            lang = sit.get("target") or "es"
            if str(sit.get("level", "")).lower() not in LEVELS:
                continue
            u = unit(f"situation/{lang}/{sit.get('id')}", "situation")
            for text in [l.get(lang) or l.get("es") for l in sit.get("lines", [])] + [p.get("example") for p in sit.get("patterns", [])] + [w.get(lang) or w.get("es") for w in sit.get("words", [])]:
                put(u, lang, text, "sentence")
    # ---- grammar ----
    for d in LANGS:
        for f in sorted((DATA / "games" / "grammar" / d).glob("*.json")):
            lesson = rj(f)
            if not isinstance(lesson, dict) or str(lesson.get("level", "")).lower() not in LEVELS:
                continue
            u = unit(f"grammar/{d}/{str(lesson.get('level')).lower()}/{f.stem}", f"grammar-{d}")
            speak = lesson.get("speak")
            if isinstance(speak, dict):
                for content in LANGS:
                    if content == d:
                        continue
                    own = speak.get(content)
                    if own is None:
                        continue
                    for text, lang in tp.split_by_markers(own, d, content):
                        put(u, lang, text, "readaloud")
                        if d == "hu" and lang != d:
                            put(u, d, text, f"readaloud-{lang}")
            for b in lesson.get("body") or []:
                if not isinstance(b, dict):
                    continue
                groups = {"list": "items", "usage": "points", "contrast": "pairs"}.get(b.get("kind"))
                for entry in (b.get(groups) or []) if groups else []:
                    if isinstance(entry, dict):
                        for ex in entry.get("examples") or []:
                            if isinstance(ex, dict):
                                put(u, d, ex.get("es"), "gexample")
            for text in tp.table_cells(lesson.get("body") or []):
                put(u, d, text, "gform")
            for it in lesson.get("items") or []:
                if not isinstance(it, dict):
                    continue
                kind = it.get("kind")
                if kind in (None, "gap") and isinstance(it.get("sentence"), str):
                    opts, ci, s = it.get("options"), it.get("correct"), it["sentence"]
                    if isinstance(opts, list) and isinstance(ci, int) and 0 <= ci < len(opts) and isinstance(opts[ci], str):
                        s = s.replace("___", opts[ci], 1)
                    put(u, d, s, "gitem")
                elif kind == "mark":
                    put(u, d, it.get("sentence"), "gitem")
                elif kind in ("why", "order", "dictation", "write"):
                    put(u, d, it.get("es"), "gitem")
                elif kind in ("transform", "noun"):
                    put(u, d, it.get("answer"), "gitem")
                # the whole sentence is said after the typed word (components/grammar/TypedKinds.tsx); an open cloze is not said
                elif kind == "fix":
                    if all(isinstance(it.get(k), t) for k, t in (("es", str), ("wrongIndex", int), ("answer", str))):
                        put(u, d, tp.fixed_sentence(it["es"], it["wrongIndex"], it["answer"]), "gitem")
                elif kind == "bank":
                    if isinstance(it.get("es"), str) and isinstance(it.get("answer"), str):
                        put(u, d, it["es"].replace("___", it["answer"], 1), "gitem")
                elif kind == "spot":
                    opts, ci, wi = it.get("options"), it.get("correctIndex"), it.get("wrongIndex")
                    if isinstance(it.get("es"), str) and isinstance(opts, list) and isinstance(ci, int) and isinstance(wi, int) and 0 <= ci < len(opts):
                        put(u, d, tp.fixed_sentence(it["es"], wi, opts[ci]), "gitem")
                elif kind == "form":
                    put(u, d, it.get("answer"), "gform")
    return units, notes


def first_appearance(units):
    """lang -> {key: (unit index, kind, src)} in first-appearance order."""
    first = {l: {} for l in LANGS}
    for ui, u in enumerate(units):
        for lang, key, kind in u["items"]:
            first[lang].setdefault(key, (ui, kind, u["src"]))
    return first


# ---------------------------------------------------------------- hashes, names

def check_hash(key: str) -> int:
    h = 0
    b = key.encode("utf-16-le")
    for i in range(0, len(b), 2):
        c = b[i] | (b[i + 1] << 8)
        h = (31 * h + c) & 0xFFFFFFFF
    return h


def clip_names(keys):
    """Pure function of the ordered key list: key -> file name (no extension). %08x of FNV-1a, then -2, -3 on a repeat."""
    used = {}
    out = {}
    for k in keys:
        base = "%08x" % tp.fnv1a(k)
        n = used.get(base, 0) + 1
        used[base] = n
        out[k] = base if n == 1 else f"{base}-{n}"
    return out


def clip_dir(lang):
    return STORE / "clips" / lang / ONE_VOICE[lang][0]


def load_kokoro_indexes():
    idx = []
    for p in (tp.OUT, tp.SENT_OUT):
        j = rj(Path(p) / "index.json") or {}
        idx.append((Path(p) / "work", j.get("files") or {}))
    return idx


KOKORO_WORK = STORE / "clips" / "kokoro" / "work"


def kokoro_names(first):
    """{lang: {"<g>|<key>": "<lang>/<g>/<hash>.mp3"}} for every web text in both voices (tts-pack.py's own rule)."""
    keys = {lang: [f"{g}|{k}" for k in first[lang] for g in ("f", "m")] for lang in tp.LANGS}
    return tp.assign_files(keys)


class Clips:
    """Finds the existing clip file of (voice dir, key), or None."""

    def __init__(self, units):
        self.kokoro = load_kokoro_indexes()
        self.names = {}
        first = first_appearance(units)
        self.kfiles = kokoro_names(first)
        for lang in ONE_VOICE:
            self.names[lang] = clip_names(list(first[lang].keys()))

    def path(self, voice, key):
        lang, g = VOICES[voice]
        if lang in ONE_VOICE:
            n = self.names[lang].get(key)
            p = clip_dir(lang) / f"{n}.mp3"
            return p if n and p.is_file() else None
        for work, files in self.kokoro:
            r = (files.get(lang) or {}).get(f"{g}|{key}")
            if r and (work / r).is_file():
                return work / r
        r = self.kfiles[lang].get(f"{g}|{key}")
        p = KOKORO_WORK / r if r else None
        return p if p and p.is_file() and p.stat().st_size > 0 else None


# ---------------------------------------------------------------- pack + index (build and selftest share this)

def sha8(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()[:8]


def build_voice(unit_clips, outdir: Path, dirname: str, pack_kb: int, hc=None):
    """unit_clips: list of units, each a list of (key, bytes | Path). Writes outdir/<dirname>/<seq4>-<hash8>.mp3 and
    outdir/<dirname>.<hash8>.idx. Returns (idx file name, stats dict)."""
    hc = hc or (lambda k: (tp.fnv1a(k), check_hash(k)))
    packs = []  # (nameHash int, [(hash, check, length)])
    cur = bytearray()
    cur_e = []
    (outdir / dirname).mkdir(parents=True, exist_ok=True)

    def close():
        nonlocal cur, cur_e
        if not cur_e:
            return
        h8 = sha8(bytes(cur))
        (outdir / dirname / f"{len(packs):04d}-{h8}.mp3").write_bytes(bytes(cur))
        packs.append((int(h8, 16), cur_e, len(cur)))
        cur = bytearray()
        cur_e = []

    for clips in unit_clips:
        for key, data in clips:
            if isinstance(data, Path):
                data = data.read_bytes()
            h, c = hc(key)
            cur += data
            cur_e.append((h, c, len(data)))
            # Closed after any clip, not only at a unit border: a grammar lesson alone is over 1 MB of audio,
            # and the page downloads the whole pack before the first clip of it can sound.
            if len(cur) >= pack_kb * 1024:
                close()
    close()
    entries = sum(len(p[1]) for p in packs)
    idx = bytearray(b"KWA1" + struct.pack("<II", len(packs), entries))
    for nh, es, _ in packs:
        idx += struct.pack("<II", nh, len(es))
    for _, es, _ in packs:
        for e in es:
            idx += struct.pack("<III", *e)
    name = f"{dirname}.{sha8(bytes(idx))}.idx"
    (outdir / name).write_bytes(bytes(idx))
    sizes = [p[2] for p in packs]
    return name, {"packs": len(packs), "entries": entries, "bytes": sum(sizes), "biggest": max(sizes) if sizes else 0}


def parse_index(b: bytes):
    """Returns (packs [(nameHash, count)], entries [(hash, check, length)]). Raises ValueError on a bad file."""
    if len(b) < 12 or b[:4] != b"KWA1":
        raise ValueError("bad magic or too short")
    pc, ec = struct.unpack_from("<II", b, 4)
    if len(b) != 12 + pc * 8 + ec * 12:
        raise ValueError(f"bad size {len(b)} for {pc} packs, {ec} entries")
    packs = [struct.unpack_from("<II", b, 12 + i * 8) for i in range(pc)]
    if sum(c for _, c in packs) != ec:
        raise ValueError("sum of counts != entryCount")
    base = 12 + pc * 8
    entries = [struct.unpack_from("<III", b, base + i * 12) for i in range(ec)]
    return packs, entries


def lookup(packs, entries, h, c):
    """Returns (pack number, offset, length) or None."""
    pos = 0
    for pi, (_, cnt) in enumerate(packs):
        off = 0
        for e in entries[pos:pos + cnt]:
            if e[0] == h and e[1] == c:
                return pi, off, e[2]
            off += e[2]
        pos += cnt
    return None


def make_lookup_table(packs, entries):
    """(hash, check) -> (pack, offset, length), the way the client builds its map once."""
    t = {}
    pos = 0
    for pi, (_, cnt) in enumerate(packs):
        off = 0
        for e in entries[pos:pos + cnt]:
            t.setdefault((e[0], e[1]), (pi, off, e[2]))
            off += e[2]
        pos += cnt
    return t


# ---------------------------------------------------------------- commands

def cmd_selftest(args):
    bad = 0
    vectors = (
        ("Mañana voy al médico.", 0x8de73d02, 0xfc73e295),
        ("a gyógyszer", 0x83a00b44, 0xa1f95dc8),
        ("Straße", 0x1dc32e38, 0x943a3bd6),
        ("\U0001F600 ok", 0x299fd47a, 0x4c1b59b9),
        ("a", 0xe40c292c, 0x00000061),
    )
    for k, h, c in vectors:
        gh, gc = tp.fnv1a(k), check_hash(k)
        ok = gh == h and gc == c
        bad += not ok
        print(("ok   " if ok else "FAIL ") + f"{k!r}: hash {gh:08x} check {gc:08x}")
    said = {"az apa": "Az apa.", "a dzsem": "A džem.", "Zsuzsa": "Žuža.", "ő (férfi)": "Ő, férfi.", "jó napot / szia": "Jó napot, szia.", "Ki az?": "Ki az?",
            "friss": "Frišš.", "Sas": "Šaš.", "kisasszony": "Kišasszony.", "szabadság": "Szabadšág.", "kulcs": "Kulcs.", "tízszer": "Tízszer.",
            "húszszor": "Húszszor.", "igazság": "Igazšág.", "egészség": "Egéššég.", "rizzsel": "Rižžel.", "játsszon": "Játsszon.", "salsa": "Salsa."}
    bare = {"az alma": "alma", "a kutya": "kutya", "az": "az", "alma": "alma", "az (ott)": "az (ott)"}
    ok = all(supertonic_text(k) == v for k, v in said.items()) and all(bare_noun(k) == v for k, v in bare.items())
    print("ok   spoken forms" if ok else "FAIL spoken forms")
    bad += not ok
    # name function: repeat hash gets -2, -3
    nm = clip_names(["a", "b", "a"])
    print("ok   names" if len(set(nm.values())) == len(nm) else "FAIL names")
    # Kokoro clip names: both voices of every text, unique per (lang, g), the (g, key) layout of tts-pack.py
    kn = kokoro_names({"es": {"hola": 1, "adiós": 1}, "en": {"hello": 1}})
    okk = kn["es"]["f|hola"] == f"es/f/{tp.hash_hex('hola')}.{tp.EXT}" and kn["en"]["m|hello"].startswith("en/m/") and len(kn["es"]) == 4
    print("ok   kokoro names" if okk else "FAIL kokoro names")
    bad += not okk
    tmp = Path(tempfile.mkdtemp(prefix="webaudio-selftest-"))
    try:
        rnd = random.Random(7)
        units = []
        want = {}
        for u in range(12):
            clips = []
            for i in range(rnd.randint(1, 6)):
                key = f"unit {u} text {i}"
                data = bytes(rnd.getrandbits(8) for _ in range(rnd.randint(200, 900)))
                clips.append((key, data))
                want[key] = data
            units.append(clips)
        # two keys forced to share a hash but with different check
        forced = {"unit 0 text 0": (0xDEADBEEF, 1), units[1][0][0]: (0xDEADBEEF, 2)}

        def hc(k):
            return forced.get(k) or (tp.fnv1a(k), check_hash(k))

        out = tmp / "audio"
        out.mkdir()
        name, st = build_voice(units, out, "es-f", 2, hc)
        ib = (out / name).read_bytes()
        packs, entries = parse_index(ib)
        okn = name == f"es-f.{sha8(ib)}.idx" and len(packs) > 1
        print(("ok   " if okn else "FAIL ") + f"index name + several packs ({len(packs)})")
        bad += not okn
        for pi, (nh, cnt) in enumerate(packs):
            pf = out / "es-f" / f"{pi:04d}-{nh:08x}.mp3"
            pb = pf.read_bytes()
            sizes = sum(e[2] for e in entries[sum(c for _, c in packs[:pi]):sum(c for _, c in packs[:pi]) + cnt])
            if sha8(pb) != f"{nh:08x}" or len(pb) != sizes:
                print("FAIL pack", pf.name)
                bad += 1
        fails = 0
        for clips in units:
            for key, data in clips:
                h, c = hc(key)
                r = lookup(packs, entries, h, c)
                if not r:
                    fails += 1
                    continue
                pi, off, ln = r
                pb = (out / "es-f" / f"{pi:04d}-{packs[pi][0]:08x}.mp3").read_bytes()
                if pb[off:off + ln] != data:
                    fails += 1
        print(("ok   " if not fails else "FAIL ") + f"round trip of {len(want)} clips, {fails} wrong")
        bad += bool(fails)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print("selftest", "FAILED" if bad else "passed")
    return 1 if bad else 0


def cmd_count(args):
    units, notes = collect()
    first = first_appearance(units)
    clips = Clips(units)
    print("units", len(units))
    for lang in LANGS:
        ks = first[lang]
        chars = sum(len(k) for k in ks)
        by = {}
        for k, (ui, kind, src) in ks.items():
            a = by.setdefault(f"{src.split('-')[0]}:{kind}", [0, 0])
            a[0] += 1
            a[1] += len(k)
        print(f"== {lang}: {len(ks)} texts, {chars} chars")
        print("   " + "  ".join(f"{k} {v[0]}/{v[1]}" for k, v in sorted(by.items())))
        if lang in ("es", "en"):
            for g in ("f", "m"):
                have = miss = mchars = size = 0
                missby = {}
                for k, (ui, kind, src) in ks.items():
                    p = clips.path(f"{lang}-{g}", k)
                    if p:
                        have += 1
                        size += p.stat().st_size
                    else:
                        miss += 1
                        mchars += len(k)
                        missby[f"{src}:{kind}"] = missby.get(f"{src}:{kind}", 0) + 1
                print(f"   {g}: recorded {have} = {size / 1048576:.1f} MB, missing {miss} texts / {mchars} chars; missing by {json.dumps(missby)}")
    return 0


def trim_silence(a, rate, thr=0.004, pad_ms=25):
    import numpy as np

    idx = np.flatnonzero(np.abs(a) > thr)
    if idx.size == 0:
        return a
    pad = int(rate * pad_ms / 1000)
    return a[max(int(idx[0]) - pad, 0): min(int(idx[-1]) + pad + 1, len(a))]


def cmd_gen_kokoro(args):
    lang = args.lang
    try:
        si, sn = (int(x) for x in args.shard.split("/"))
        assert 0 <= si < sn
    except Exception:
        print("--shard must be I/N with 0 <= I < N")
        return 1
    units, _ = collect()
    first = first_appearance(units)
    files = kokoro_names(first)
    clips = Clips(units)
    todo = []  # (g, key); the shard is taken over the full key list, so it does not move while clips appear
    for pos, key in enumerate(first[lang]):
        if pos % sn != si:
            continue
        for g in ("f", "m"):
            if not clips.path(f"{lang}-{g}", key):
                todo.append((g, key))
    if args.limit:
        left = {"f": args.limit, "m": args.limit}
        pick = []
        for g, key in todo:
            if left[g] > 0:
                left[g] -= 1
                pick.append((g, key))
        todo = pick
    tp.SET = "sentences"  # sentence-pack encoding (VBR), as the Kokoro sentence clips web-audio already reuses
    try:
        k = tp.make_kokoro(args.threads)
        code = tp.LANG_CODE[lang]
        if lang == "es":
            try:
                k.create("hola", voice=tp.VOICES["es"][0], lang=code)
            except Exception:
                code = "es"
    except Exception as e:
        print("cannot load the engine:", str(e)[:200])
        return 1
    (STORE / "clips").mkdir(parents=True, exist_ok=True)
    failf = STORE / "clips" / f"kokoro-{lang}.fail-{si}.txt"
    t0 = time.time()
    written = failed = 0
    for n, (g, key) in enumerate(todo):
        pk = f"{g}|{key}"
        path = KOKORO_WORK / files[lang][pk]
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            samples, sr = k.create(key, voice=tp.voice_of(lang, pk), speed=1.0, lang=code)
            if sr != tp.SAMPLE_RATE:
                raise ValueError(f"sample rate {sr}")
            samples = tp.trim_silence(samples)
            if len(samples) < int(0.05 * tp.SAMPLE_RATE):
                raise ValueError("audio shorter than 50 ms")
            tp.write_audio(path, samples)
            written += 1
        except Exception as e:
            failed += 1
            with failf.open("a", encoding="utf-8") as f:
                f.write(f"{pk}\t{str(e)[:150]}".replace("\n", " ") + "\n")
        if (n + 1) % 500 == 0:
            print(f"{lang} shard {si}/{sn}: {n + 1}/{len(todo)}, written {written}, failed {failed}, {time.time() - t0:.0f} s", flush=True)
    print(f"done {lang} shard {si}/{sn}: written {written}, failed {failed}, {time.time() - t0:.0f} s", flush=True)
    return 0


# words that keep a foreign s (an sz): salsa, quesadilla, a milkshake
FOREIGN_S = re.compile(r"\w*sh\w*|(?:salsa|quesadilla|nachos|chilaquiles|metrobús|steak)\w*", re.I)
# the letters of a Hungarian word, longest first; zsz = ház + szám, tíz + szer
HU_LETTERS = re.compile(r"ddzs|dzs|zsz|zzs|zs|ssz|szs(?!z)|sz|ccs|cs|ss|s|.", re.I | re.S)


def spoken_word(word: str) -> str:
    """A Hungarian word as the voice reads it right. It says zs as s, and s often as sz ("friss" as "frisz"): ž and š come out right."""
    if len(word) == 1 or FOREIGN_S.fullmatch(word):
        return word
    word = re.sub(r"^(igaz|nehéz|köz(?=ség)|víz(?=sug))s", r"\1š", word, flags=re.I)  # igaz + ság, no zs in it
    out = []
    for x in HU_LETTERS.findall(word):
        low = x.lower()
        if low == "szs":  # egész + ség
            x = "šš"
        elif low in ("s", "ss"):
            x = x.replace("s", "š").replace("S", "Š")
        elif low.endswith("zs"):
            x = re.sub("zs", "ž", x).replace("Zs", "Ž").replace("zž", "žž")
        out.append(x)
    return "".join(out)


def supertonic_text(key: str) -> str:
    """What the voice is given: the spoken words, and a sentence, not a bare word."""
    text = re.sub(r"\s*/\s*", ", ", key)
    text = re.sub(r"\s*\(([^)]*)\)", r", \1", text).strip(" ,")
    text = re.sub(r"[^\W\d_]+", lambda m: spoken_word(m[0]), text)
    text = text[:1].upper() + text[1:]
    return text if text[-1:] in (".", "?", "!") else text.rstrip(",:;") + "."


def hisses(samples, rate):
    """(how many s, how many sz) are heard: a Hungarian s hisses around 4 kHz, an sz around 8 kHz."""
    import numpy as np

    size, hop = int(0.02 * rate), int(0.005 * rate)
    window = np.hanning(size)
    hz = np.fft.rfftfreq(size, 1 / rate)
    power = [np.abs(np.fft.rfft(samples[i:i + size] * window)) ** 2 for i in range(0, len(samples) - size, hop)]
    loudest = max((p.sum() for p in power), default=0)
    found = [0, 0]
    run = []
    for p in [*power, None]:
        if p is not None and p.sum() > loudest * 2e-4 and p[hz > 1800].sum() > 4 * p[hz < 1000].sum():
            run.append(p)
            continue
        if len(run) >= 11:  # 55 ms, shorter ones are bursts of t and k
            total = sum(run[1:-1])
            low = total[(hz > 1800) & (hz < 4200)].sum() / total[(hz > 1800) & (hz < 11000)].sum()
            found[0 if low >= 0.35 else 1] += 1
        run = []
    return tuple(found)


def wrong_hiss(key: str, samples, rate) -> bool:
    """True if the clip has fewer s or more sz than the Hungarian text can have."""
    text = supertonic_text(key).lower()
    least_s = len(re.findall("š+", text))
    most_sz = len(re.findall(r"s+z|x|c(?!s)|(?<=t)s|z(?![aeiouáéíóöőúüűbdgvmnlrjzs])", text)) + len(FOREIGN_S.findall(text))
    s, sz = hisses(samples, rate)
    return s < least_s or sz > most_sz


def cmd_recheck(args):
    """The Hungarian clips that say an s wrong, or were recorded from a wrong spelling; --drop moves them aside for gen."""
    import soundfile as sf

    units, _ = collect()
    first = first_appearance(units)["hu"]
    own = {key for u in units for l, key, kind in u["items"] if l == "hu" and not kind.startswith("readaloud-")}
    names = clip_names(list(first))
    folder = clip_dir("hu")
    aside = folder.with_name(folder.name + "-aside")
    checked = 0
    wrong = []
    for key in first:
        path = folder / f"{names[key]}.mp3"
        # igazság, egészség, házszám: the spelling given to the voice was wrong
        respelled = re.search(r"(?:igaz|nehéz|köz(?=ség)|víz(?=sug))s|szs(?!z)|zsz", key, re.I)
        if key not in own or not path.is_file() or not (respelled or re.search("[sz]", key, re.I)):
            continue
        checked += 1
        # those are only moved aside, once: a second look after gen goes without --drop
        if (respelled and args.drop) or wrong_hiss(key, *sf.read(str(path), dtype="float32")):
            wrong.append(key)
            if args.drop:
                aside.mkdir(parents=True, exist_ok=True)
                os.replace(path, aside / path.name)
    (STORE / "clips" / "hu-supertonic.hiss.txt").write_text("\n".join(wrong), encoding="utf-8")
    print(f"hu: {checked} clips checked, {len(wrong)} wrong{', moved aside: run gen' if args.drop else ''}")
    return 0


def cmd_gen_supertonic(args):
    import difflib

    import numpy as np
    import sherpa_onnx
    import soundfile as sf

    lang = args.lang
    si, sn = (int(x) for x in args.shard.split("/"))
    if not args.models or not 0 <= si < sn:
        print("need --models DIR, and --shard I/N with 0 <= I < N")
        return 1
    d = Path(args.models) / SUPERTONIC[lang][1]
    files = {n: str(d / f"{n}.int8.onnx") for n in ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")}
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(
            **files, tts_json=str(d / "tts.json"), unicode_indexer=str(d / "unicode_indexer.bin"), voice_style=str(d / "voice.bin")),
        num_threads=args.threads)))
    ears = {}

    def heard(audio, rate, spoken):
        if spoken not in ears:
            w = Path(args.listener)
            ears[spoken] = sherpa_onnx.OfflineRecognizer.from_whisper(
                encoder=str(w / "turbo-encoder.int8.onnx"), decoder=str(w / "turbo-decoder.int8.onnx"),
                tokens=str(w / "turbo-tokens.txt"), language=spoken, num_threads=args.threads)
        stream = ears[spoken].create_stream()
        # without silence around it Whisper leaves out the last word
        stream.accept_waveform(rate, np.concatenate([np.zeros(rate // 2, dtype="float32"), audio, np.zeros(rate, dtype="float32")]))
        ears[spoken].decode_stream(stream)
        return stream.result.text

    letters = lambda t: re.sub(r"[\W_]", "", t.lower())
    units, _ = collect()
    first = first_appearance(units)[lang]
    # a text that is also Hungarian somewhere is said in Hungarian
    own = {key for u in units for l, key, kind in u["items"] if l == lang and not kind.startswith("readaloud-")}
    keys = list(first)
    names = clip_names(keys)
    outdir = clip_dir(lang)
    outdir.mkdir(parents=True, exist_ok=True)
    doubt = STORE / "clips" / f"{lang}-supertonic.doubt-{si}.txt"
    t0 = time.time()
    written = failed = 0
    todo = [k for pos, k in enumerate(keys) if pos % sn == si and not (outdir / f"{names[k]}.mp3").is_file()]
    for key in todo[:args.limit or None]:
        kind = first[key][1]
        spoken = lang if key in own else kind.split("-")[1]
        text = supertonic_text(key) if spoken == lang else (key if key[-1] in ".?!" else key.rstrip(",:;") + ",")
        best = None
        # Whisper does not know a shorter word, and in a longer text its doubts were only numbers written in digits and its own repeats
        listen = args.listener and 3 < len(letters(key)) < 20
        for _ in range(3):  # until the listener and the hiss are right
            config = sherpa_onnx.GenerationConfig()
            config.sid, config.speed, config.num_steps, config.extra = 0, 0.85 if spoken == lang else 0.92, 16, {"lang": spoken}
            made = tts.generate(text, config)
            rate = int(made.sample_rate)
            s = trim_silence(np.asarray(made.samples, dtype="float32"), rate, 0.004, 60)
            peak = float(np.abs(s).max()) if s.size else 0.0
            if len(s) / max(rate, 1) < MIN_DUR or peak <= MIN_PEAK:
                continue
            s = s * (0.8 / peak)
            text_heard = heard(s, rate, spoken) if listen else key
            match = difflib.SequenceMatcher(None, letters(key), letters(text_heard)).ratio()
            if spoken == lang and wrong_hiss(key, s, rate):
                match -= 0.5  # Whisper writes "friss" even where it hears "frisz"
            if best is None or match > best[0]:
                best = (match, text_heard, s, rate)
            if match >= 0.85:
                break
        if best is None:
            failed += 1
            continue
        if best[0] < 0.85:
            with doubt.open("a", encoding="utf-8") as f:
                f.write(f"{best[0]:.2f}\t{key}\t{best[1].strip()}\n")
        path = outdir / f"{names[key]}.mp3"
        tmp = path.with_name(path.name + ".part")
        sf.write(str(tmp), best[2], best[3], format="MP3", subtype="MPEG_LAYER_III", compression_level=0.7, bitrate_mode="VARIABLE")
        os.replace(tmp, path)
        written += 1
        if written % 100 == 0:
            print(f"{lang} shard {si}/{sn}: {written}/{len(todo)}, failed {failed}, {time.time() - t0:.0f} s", flush=True)
    print(f"done {lang} shard {si}/{sn}: written {written}, failed {failed}, {time.time() - t0:.0f} s", flush=True)
    return 1 if failed else 0


def cmd_gen(args):
    if args.lang in ("es", "en"):
        return cmd_gen_kokoro(args)
    if args.lang in SUPERTONIC:
        return cmd_gen_supertonic(args)
    import numpy as np
    import soundfile as sf

    lang = args.lang
    voice, folder = PIPER[lang]
    models = args.models or os.environ.get("KIMACHA_PIPER_MODELS")
    if not models:
        print("need --models DIR or env KIMACHA_PIPER_MODELS")
        return 1
    try:
        si, sn = (int(x) for x in args.shard.split("/"))
        assert 0 <= si < sn
    except Exception:
        print("--shard must be I/N with 0 <= I < N")
        return 1
    d = Path(models) / folder
    try:
        import sherpa_onnx

        onnx = sorted(d.glob("*.onnx"))
        if len(onnx) != 1:
            raise RuntimeError(f"expected one .onnx in {d}, found {len(onnx)}")
        tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(
                vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=str(onnx[0]), tokens=str(d / "tokens.txt"), data_dir=str(d / "espeak-ng-data")),
                num_threads=args.threads, provider="cpu")))
    except Exception as e:
        print("cannot load the engine:", str(e)[:200])
        return 1
    units, _ = collect()
    keys = list(first_appearance(units)[lang].keys())
    names = clip_names(keys)
    if args.limit:
        keys = keys[:args.limit]
    outdir = clip_dir(lang)
    outdir.mkdir(parents=True, exist_ok=True)
    failf = STORE / "clips" / f"{lang}-{voice}.fail-{si}.txt"

    def fail(key, why):
        with failf.open("a", encoding="utf-8") as f:
            f.write(f"{key}\t{why}\n")

    t0 = time.time()
    written = skipped = failed = 0
    for pos, key in enumerate(keys):
        if pos % sn != si:
            continue
        path = outdir / f"{names[key]}.mp3"
        if path.is_file():
            skipped += 1
            continue
        try:
            audio = tts.generate(key, sid=0, speed=1.0)
            rate = int(audio.sample_rate)
            s = np.asarray(audio.samples, dtype="float32")
            s = trim_silence(s, rate) * args.gain
            peak = float(np.abs(s).max()) if s.size else 0.0
            if peak > 0.98:
                s = s * (0.98 / peak)
                peak = 0.98
            dur = len(s) / rate
            if dur < MIN_DUR or peak <= MIN_PEAK:
                failed += 1
                fail(key, f"too short or quiet (dur {dur:.3f} s, peak {peak:.3f})")
                continue
            tmp = path.with_name(path.name + ".part")
            sf.write(str(tmp), s, rate, format="MP3", subtype="MPEG_LAYER_III", compression_level=0.7, bitrate_mode="VARIABLE")
            os.replace(tmp, path)
            written += 1
        except Exception as e:
            failed += 1
            fail(key, "exception: " + str(e)[:150].replace("\n", " "))
        if (written + failed) and (written + failed) % 500 == 0:
            print(f"{lang} shard {si}/{sn}: written {written}, skipped {skipped}, failed {failed}, {time.time() - t0:.0f} s", flush=True)
    print(f"done {lang} shard {si}/{sn}: written {written}, skipped {skipped}, failed {failed}, {time.time() - t0:.0f} s", flush=True)
    return 0


def cmd_build(args):
    voices = [v.strip() for v in args.voices.split(",") if v.strip()]
    for v in voices:
        if v not in VOICES:
            print("unknown voice", v)
            return 1
    units, _ = collect()
    clips = Clips(units)
    new = STORE / "out.new"
    if new.exists():
        shutil.rmtree(new)
    audio = new / "audio"
    audio.mkdir(parents=True)
    manifest = {}
    report = {"voices": {}}
    total_files = total_bytes = 0
    bad = False
    for v in voices:
        lang, g = VOICES[v]
        seen = set()
        unit_clips = []
        wanted = missing = 0
        for u in units:
            uc = []
            for l, key, kind in u["items"]:
                if l != lang or key in seen:
                    continue
                seen.add(key)
                wanted += 1
                p = clips.path(v, key)
                if p:
                    uc.append((key, p))
                else:
                    missing += 1
            if uc:
                unit_clips.append(uc)
        recorded = wanted - missing
        if recorded == 0:
            print(f"WARNING {v}: zero clips, left out of the manifest")
            continue
        name, st = build_voice(unit_clips, audio, v, args.pack_kb)
        m = manifest.setdefault(lang, {})
        for gg in (("f", "m") if g == "x" else (g,)):
            m[gg] = name
        files = st["packs"] + 1
        total_files += files
        total_bytes += st["bytes"]
        if st["biggest"] > MAX_PACK:
            print(f"FAIL {v}: a pack is over 24 MiB ({st['biggest']} bytes)")
            bad = True
        mb = st["bytes"] / 1048576
        report["voices"][v] = {"wanted": wanted, "recorded": recorded, "missing": missing, "packs": st["packs"], "mb": round(mb, 2), "biggest_kb": round(st["biggest"] / 1024), "index": name}
        print(f"{v}: wanted {wanted}, recorded {recorded}, missing {missing}, packs {st['packs']}, {mb:.1f} MB, biggest pack {st['biggest'] / 1024:.0f} KB")
    total_files += 1  # manifest.json
    report["total_files"] = total_files
    report["total_mb"] = round(total_bytes / 1048576, 2)
    (audio / "manifest.json").write_text(json.dumps({"v": 1, "voices": manifest}, separators=(",", ":")), encoding="utf-8")
    (new / "report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(f"total: {total_files} files, {total_bytes / 1048576:.1f} MB")
    if total_files > MAX_FILES:
        print(f"FAIL: more than {MAX_FILES} files")
        bad = True
    if bad:
        print("build failed, STORE/out left untouched (new build in out.new)")
        return 1
    out = STORE / "out"
    if out.exists():
        shutil.rmtree(out)
    os.replace(new, out)
    return 0


def cmd_verify(args):
    audio = STORE / "out" / "audio"
    problems = []
    try:
        man = json.loads((audio / "manifest.json").read_text(encoding="utf-8"))
        assert man.get("v") == 1
    except Exception as e:
        print("FAIL manifest:", str(e)[:150])
        return 1
    idxs = {}  # index name -> parsed
    for lang, m in man["voices"].items():
        for g, name in m.items():
            idxs.setdefault(name, []).append((lang, g))
    parsed = {}
    for name, users in idxs.items():
        try:
            b = (audio / name).read_bytes()
            if name.split(".")[1] != sha8(b):
                raise ValueError("index hash does not match its name")
            packs, entries = parse_index(b)
            folder = name.split(".")[0]
            for pi, (nh, cnt) in enumerate(packs):
                pf = audio / folder / f"{pi:04d}-{nh:08x}.mp3"
                pb = pf.read_bytes()
                start = sum(c for _, c in packs[:pi])
                if len(pb) != sum(e[2] for e in entries[start:start + cnt]):
                    raise ValueError(f"{pf.name}: size mismatch")
                if sha8(pb) != f"{nh:08x}":
                    raise ValueError(f"{pf.name}: name hash does not match the bytes")
            parsed[name] = (folder, packs, entries)
            print(f"ok   {name}: {len(packs)} packs, {len(entries)} entries")
        except Exception as e:
            problems.append(f"{name}: {str(e)[:150]}")
            print("FAIL", problems[-1])
    import soundfile as sf

    units, _ = collect()
    first = first_appearance(units)
    clips = Clips(units)
    rnd = random.Random(1)
    for lang, m in man["voices"].items():
        for g, name in m.items():
            if name not in parsed:
                continue
            voice = f"{lang}-{g}" if lang in ("es", "en") else f"{lang}-x"
            folder, packs, entries = parsed[name]
            table = make_lookup_table(packs, entries)
            rec = [k for k in first[lang] if clips.path(voice, k)]
            pick = rnd.sample(rec, min(args.sample, len(rec)))
            okc = 0
            for k in pick:
                r = table.get((tp.fnv1a(k), check_hash(k)))
                if not r:
                    problems.append(f"{voice}: not in index: {k[:40]!r}")
                    continue
                pi, off, ln = r
                pb = (audio / folder / f"{pi:04d}-{packs[pi][0]:08x}.mp3").read_bytes()
                try:
                    s, rate = sf.read(io.BytesIO(pb[off:off + ln]), dtype="float32")
                    peak = float(abs(s).max()) if len(s) else 0.0
                    if len(s) / rate < MIN_DUR or peak <= MIN_PEAK:
                        raise ValueError(f"dur {len(s) / rate:.3f} s, peak {peak:.3f}")
                    okc += 1
                except Exception as e:
                    problems.append(f"{voice}: bad clip {k[:40]!r}: {str(e)[:80]}")
            print(f"{'ok  ' if okc == len(pick) else 'FAIL'} {voice}: {okc}/{len(pick)} sampled clips decode (of {len(rec)} recorded)")
    for p in problems:
        print("PROBLEM", p)
    print("verify", "FAILED" if problems else "passed")
    return 1 if problems else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("selftest")
    sub.add_parser("count")
    g = sub.add_parser("gen")
    g.add_argument("--lang", choices=("es", "en", "hu", "de"), required=True)
    g.add_argument("--models")
    g.add_argument("--listener")
    g.add_argument("--shard", default="0/1")
    g.add_argument("--limit", type=int, default=0)
    g.add_argument("--threads", type=int, default=1)
    g.add_argument("--gain", type=float, default=1.0)
    r = sub.add_parser("recheck")
    r.add_argument("--drop", action="store_true")
    b = sub.add_parser("build")
    b.add_argument("--voices", default="es-f,es-m,en-f,en-m,hu-x,de-x")
    b.add_argument("--pack-kb", type=int, default=192)
    v = sub.add_parser("verify")
    v.add_argument("--sample", type=int, default=200)
    args = ap.parse_args()
    sys.exit({"selftest": cmd_selftest, "count": cmd_count, "gen": cmd_gen, "recheck": cmd_recheck, "build": cmd_build, "verify": cmd_verify}[args.cmd](args))


if __name__ == "__main__":
    main()
