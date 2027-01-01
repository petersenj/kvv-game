"""Generate offline German fallback clips. Requires ffmpeg and Node.
uv run --no-project --with espeakng-loader==0.2.4 python scripts/build-announcements.py
"""
import base64
import ctypes as c
import json
from pathlib import Path
import re
import subprocess

import espeakng_loader as loader

root = Path(__file__).resolve().parents[1]
script = """import {stations,label} from './src/network/network.js'
console.log(JSON.stringify(Object.keys(stations).map(id=>label({id}))))"""
names = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=root))
lib = c.CDLL(str(loader.get_library_path()))
rate = lib.espeak_Initialize(2, 0, str(loader.get_data_path()).encode(), 0)
if rate < 1 or lib.espeak_SetVoiceByName(b'de') != 0:
    raise RuntimeError('German voice unavailable')
lib.espeak_SetParameter(1, 150, 0)
samples = bytearray()


@c.CFUNCTYPE(c.c_int, c.c_void_p, c.c_int, c.c_void_p)
def collect(data, length, events):
    if data:
        samples.extend(c.string_at(data, length * 2))
    return 0


lib.espeak_SetSynthCallback(collect)
clips = {}
for name in sorted(set(names + ['Nächster Halt', 'Ausstieg links', 'Endstation. Fahrgäste bitte aussteigen.'])):
    text = re.sub(r' \((.+)\)$', r', \1', name).replace('Hbf', 'Hauptbahnhof').replace(' Bf', ' Bahnhof')
    phrase = text.encode('utf8')
    samples.clear()
    if lib.espeak_Synth(phrase, len(phrase)+1, 0, 1, 0, 1, None, None) or not samples:
        raise RuntimeError(name)
    mp3 = subprocess.check_output([
        'ffmpeg', '-loglevel', 'error', '-f', 's16le', '-ar', str(rate), '-i', '-',
        '-af', 'areverse,silenceremove=start_periods=1:start_threshold=-52dB:start_silence=0.07,areverse',
        '-ar', '16000', '-b:a', '20k', '-f', 'mp3', '-'], input=samples)
    clips[name] = base64.b64encode(mp3).decode()
(root / 'src/data/announcements.json').write_text(json.dumps(clips, ensure_ascii=False, indent=1)+'\n')
