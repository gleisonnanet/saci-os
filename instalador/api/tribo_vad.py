import io
import math
import wave
from array import array
from collections import deque
from typing import Any, Callable, Dict, List, Optional

try:
    import webrtcvad
    HAS_WEBRTCVAD = True
except ImportError:
    HAS_WEBRTCVAD = False

SAMPLE_RATE = 16000

def _frame_stats(frame: bytes) -> tuple:
    """(rms 0..1, clip_ratio 0..1) — clip = amostras encostadas no teto int16."""
    samples = array("h", frame)
    if not samples:
        return 0.0, 0.0
    acc = 0
    clipped = 0
    for s in samples:
        acc += s * s
        if s >= 30000 or s <= -30000:
            clipped += 1
    return math.sqrt(acc / len(samples)) / 32768.0, clipped / len(samples)

class SpeechSegmenter:
    """
    webrtcvad + portão de energia, máquina de estados de ring buffer.
    voiced(frame) = webrtcvad.is_speech AND rms >= energy_threshold.
    Eventos "end" carregam estatísticas do segmento para os filtros de
    qualidade (voiced_ratio, avg_rms, peak_rms).
    """

    def __init__(self, tuning: Dict[str, Any], *, frame_ms: int = 20,
                 is_speech_fn: Optional[Callable[[bytes], bool]] = None):
        t = tuning
        self.tuning = t
        self.frame_bytes = SAMPLE_RATE * 2 * frame_ms // 1000
        self.frame_ms = frame_ms
        self.max_frames = int(float(t["max_segment_s"]) * 1000 / frame_ms)
        self.energy_threshold = float(t["energy_threshold"])
        self.trigger_ratio = float(t["trigger_ratio"])
        self.release_ratio = float(t["release_ratio"])

        if is_speech_fn is not None:
            self._base_is_speech = is_speech_fn
        else:
            if not HAS_WEBRTCVAD:
                raise RuntimeError("webrtcvad não instalado neste ambiente")
            vad = webrtcvad.Vad(int(t["aggressiveness"]))
            self._base_is_speech = lambda frame: vad.is_speech(frame, SAMPLE_RATE)

        self._ring: deque = deque(maxlen=max(1, int(t["pre_ms"]) // frame_ms))
        self._tail: deque = deque(maxlen=max(1, int(t["silence_end_ms"]) // frame_ms))
        self._buf = bytearray()
        self._frames: List[bytes] = []
        self._voiced_flags: List[bool] = []
        self._rms_values: List[float] = []
        self._clip_values: List[float] = []
        self.triggered = False
        self.last_rms = 0.0
        self.last_clip = 0.0
        self.last_voiced = False

    def reset(self) -> None:
        self._ring.clear()
        self._tail.clear()
        self._buf.clear()
        self._frames = []
        self._voiced_flags = []
        self._rms_values = []
        self._clip_values = []
        self.triggered = False

    def _finish(self) -> Dict[str, Any]:
        pcm = b"".join(self._frames)
        duration = len(pcm) / (SAMPLE_RATE * 2)
        n = max(1, len(self._voiced_flags))
        stats = {
            "voiced_ratio": round(sum(self._voiced_flags) / n, 3),
            "avg_rms": round(sum(self._rms_values) / max(1, len(self._rms_values)), 4),
            "peak_rms": round(max(self._rms_values, default=0.0), 4),
            "clip_ratio": round(sum(self._clip_values) / max(1, len(self._clip_values)), 4),
        }
        self._frames = []
        self._voiced_flags = []
        self._rms_values = []
        self._clip_values = []
        self._ring.clear()
        self._tail.clear()
        self.triggered = False
        return {"type": "end", "pcm": pcm, "duration": round(duration, 3), **stats}

    def feed(self, chunk: bytes, manual_override: bool = False) -> List[Dict[str, Any]]:
        events: List[Dict[str, Any]] = []
        self._buf.extend(chunk)

        while len(self._buf) >= self.frame_bytes:
            frame = bytes(self._buf[: self.frame_bytes])
            del self._buf[: self.frame_bytes]

            rms, clip = _frame_stats(frame)
            if manual_override:
                voiced = True
            else:
                try:
                    voiced = bool(self._base_is_speech(frame)) and rms >= self.energy_threshold
                except Exception:
                    voiced = False
            self.last_rms = rms
            self.last_clip = clip
            self.last_voiced = voiced

            if not self.triggered:
                self._ring.append((frame, voiced, rms, clip))
                voiced_count = sum(1 for _, v, _r, _c in self._ring if v)
                if len(self._ring) == self._ring.maxlen and voiced_count >= self.trigger_ratio * self._ring.maxlen:
                    self.triggered = True
                    for f, v, r, cl in self._ring:
                        self._frames.append(f)
                        self._voiced_flags.append(v)
                        self._rms_values.append(r)
                        self._clip_values.append(cl)
                    self._ring.clear()
                    self._tail.clear()
                    events.append({"type": "start"})
            else:
                self._frames.append(frame)
                self._voiced_flags.append(voiced)
                self._rms_values.append(rms)
                self._clip_values.append(clip)
                self._tail.append(voiced)
                unvoiced = sum(1 for v in self._tail if not v)
                if len(self._tail) == self._tail.maxlen and unvoiced >= self.release_ratio * self._tail.maxlen:
                    events.append(self._finish())
                elif len(self._frames) >= self.max_frames:
                    ev = self._finish()
                    ev["forced"] = True
                    events.append(ev)
        return events

    def flush(self) -> Optional[Dict[str, Any]]:
        if self.triggered and self._frames:
            return self._finish()
        self.reset()
        return None


def evaluate_segment(ev: Dict[str, Any], tuning: Dict[str, Any]) -> Optional[str]:
    """Filtros de qualidade: retorna o MOTIVO da rejeição, ou None se passa."""
    if ev.get("manual", False):
        return None
    if ev["duration"] * 1000 < float(tuning["min_speech_ms"]):
        return f"muito curto ({ev['duration']}s < {int(tuning['min_speech_ms'])}ms)"
    if ev.get("voiced_ratio", 1.0) < float(tuning["min_voiced_ratio"]):
        return (f"baixa proporção de voz ({ev.get('voiced_ratio')}) — "
                f"provável clique/ruído impulsivo")
    if ev.get("avg_rms", 1.0) < float(tuning["min_avg_energy"]):
        return f"energia média baixa ({ev.get('avg_rms')}) — fonte distante/ruído de fundo"
    return None


def _pcm_to_wav(pcm: bytes) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm)
    return buf.getvalue()
