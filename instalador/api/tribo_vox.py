"""Vox ASR worker. Read mono PCM16 on stdin, return text on stdout."""
import json
import os
import sys
from pathlib import Path

for variable in ('OPENBLAS_NUM_THREADS','OMP_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[variable]='1'

from vosk import KaldiRecognizer, Model, SetLogLevel


def recognize(language, stream):
    if language not in ('pt','es','en'):
        raise ValueError('Unsupported language')
    SetLogLevel(-1)
    model = Model(str(Path('vox') / language))
    recognizer = KaldiRecognizer(model, 16000)
    parts = []
    while chunk := stream.read(8000):
        if recognizer.AcceptWaveform(chunk):
            parts.append(json.loads(recognizer.Result())['text'])
    parts.append(json.loads(recognizer.FinalResult())['text'])
    return ' '.join(part for part in parts if part)


if __name__ == '__main__':
    print(recognize(sys.argv[1], sys.stdin.buffer))
