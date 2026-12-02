#!/usr/bin/env python3
"""Synthesize one WAV per caption cue with locally installed CPU Piper."""
import json
import sys
import wave
from pathlib import Path

import onnxruntime
from piper import PiperVoice, SynthesisConfig
from piper.config import PiperConfig

model, work = (Path(arg) for arg in sys.argv[1:])
options = onnxruntime.SessionOptions()
options.intra_op_num_threads = 4
options.inter_op_num_threads = 1
session = onnxruntime.InferenceSession(str(model), sess_options=options, providers=['CPUExecutionProvider'])
assert session.get_providers() == ['CPUExecutionProvider']
voice = PiperVoice(session=session, config=PiperConfig.from_dict(json.loads(Path(f'{model}.json').read_text())))
settings = SynthesisConfig(length_scale=1.05, noise_scale=0.60, noise_w_scale=0.72)
for key, lines in json.loads((work / 'narration.json').read_text()).items():
    for index, line in enumerate(lines):
        with wave.open(str(work / f'{key}-{index}.wav'), 'wb') as output:
            voice.synthesize_wav(line, output, syn_config=settings)
