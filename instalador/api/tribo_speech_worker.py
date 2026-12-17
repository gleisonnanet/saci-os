"""One persistent, unprivileged CPU engine per inherited socket."""
import base64
import ctypes as ct
import io
import json
import re
import socket
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np


def piper():
    lib = ct.CDLL('./tribo_piper.so')
    lib.open_voice.argtypes = [ct.c_char_p, ct.c_char_p]
    lib.open_voice.restype = ct.c_void_p
    lib.speak.argtypes = [ct.c_void_p,ct.c_char_p,ct.c_float,ct.c_void_p,ct.c_int,ct.POINTER(ct.c_int)]
    voices = {}
    for lang, file in [('pt',b'faber.onnx'),('en',b'en.onnx'),('es',b'es.onnx')]:
        if Path(file.decode()).exists():
            voices[lang] = lib.open_voice(file,file+b'.json')
            if not voices[lang]:
                raise RuntimeError(lang)

    def generate(text, lang, speed):
        buf = np.empty(24000*100,dtype=np.float32)
        rate = ct.c_int()
        n = lib.speak(voices[lang],text.encode(),speed,buf.ctypes.data,len(buf),ct.byref(rate))
        if n<=0:
            raise ValueError('Piper synthesis failed')
        return buf[:n], rate.value
    return generate


def kokoro():
    import onnxruntime as rt
    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 3
    opts.inter_op_num_threads = 1
    sess = rt.InferenceSession('models/kokoro-v1.0.onnx',opts,providers=['CPUExecutionProvider'])
    with np.load('models/voices-v1.0.bin') as bank:
        voices = {k:bank[k] for k in ['pf_dora','af_heart','ef_dora']}
    vocab = json.loads(Path('config.json').read_text())['vocab']

    def generate(text, lang, speed):
        code,voice = {'pt':('pt-br','pf_dora'),'en':('en-us','af_heart'),'es':('es','ef_dora')}[lang]
        phones = subprocess.check_output(['espeak-ng','-q','--ipa','-v',code,'--stdin'],input=text,text=True,timeout=8).strip()
        tokens = [vocab[c] for c in phones if c in vocab]
        if not 0 < len(tokens) <= 510:
            raise ValueError('Invalid phoneme count')
        style = voices[voice][len(tokens)-1].reshape(1,-1)
        audio = sess.run(None,{'tokens':np.array([[0,*tokens,0]],dtype=np.int64),
                              'style':style,'speed':np.array([speed],np.float32)})[0]
        return audio.flatten(),24000
    return generate


def libra():
    sys.path.insert(0,str(Path.cwd()))
    from libra_tts import LibraTTS
    tts = LibraTTS(model='model',backend='onnx',threads=3)
    def generate(text, lang, speed):
        audio = tts.synthesize(text,voice='sofia',lang=lang,seed=0)
        if speed != 1:
            audio = np.interp(np.arange(0,len(audio),speed),np.arange(len(audio)),audio)
        return audio,tts.sample_rate
    return generate


def pt_score(text):
    """Prefer well-formed spoken questions among close acoustic alternatives."""
    score = 0
    if re.fullmatch(r'(?:que horas(?: são)?|qual (?:é )?a (?:hora|capital)|quanto espaço(?: livre)?|onde fica .+|pare|espere|pausa|cancele|pode parar)',text):
        score += .7
    if re.match(r'^(?:que horas|onde fica|para que serve|o que é)\b',text):
        score += .35
    if re.search(r'^(?:por favor )?(?:por que|como|onde|quando|qual|quanto|quantos|quem|o que)\b',text):
        score += .45
    if re.search(r'\b(?:por que|o que|como|qual|quem)\b.+?\b(?:é|são|está|estão)\b',text):
        score += .65
    if re.search(r'^(por favor )?(me diga|me explique|você pode me|pode me)\b',text):
        score += .65
    if re.search(r'\b(quanta|muita|pouca) (tempo|espaço|dinheiro|trabalho)\b',text):
        score -= 1.2
    if re.search(r'\b(da|de|do|para|por|e|em|com|que|uma|um)$',text):
        score -= .65
    return score


def best_result(raw):
    result = json.loads(raw)
    if 'alternatives' not in result:
        return result.get('text','')
    alts = result['alternatives']
    if not alts or not alts[0].get('text'):
        return ''
    top = alts[0].get('confidence',0)
    candidates = [(pt_score(a['text']) - i*.13 + .15*(a.get('confidence',0)-top),-i,a['text'])
                  for i,a in enumerate(alts) if a.get('text') and a.get('confidence',0)>=top-3]
    return max(candidates)[2]


def vox():
    import vosk
    vosk.SetLogLevel(-1)
    models = {lang:vosk.Model('vox/'+lang) for lang in ('pt','en','es') if Path('vox',lang).is_dir()}
    def new_rec(lang):
        rec = vosk.KaldiRecognizer(models[lang],16000)
        if lang=='pt':
            rec.SetMaxAlternatives(4)
        return rec
    sessions = {}
    def recognize(data,lang,speed):
        if isinstance(data,dict):
            sid = data['id']
            if data.get('cancel'):
                sessions.pop(sid,None)
                return b''
            if sid not in sessions:
                if len(sessions)>=8:
                    raise RuntimeError('Session limit')
                sessions[sid] = (new_rec(lang),[])
            rec,parts = sessions[sid]
            raw = base64.b64decode(data['pcm'])
            if raw and rec.AcceptWaveform(raw):
                parts.append(best_result(rec.Result()))
            if data['final']:
                sessions.pop(sid)
                tail = best_result(rec.FinalResult())
            else:
                tail = json.loads(rec.PartialResult()).get('partial','')
            return ' '.join(filter(None,[*parts,tail])).encode()

        rec = new_rec(lang)
        raw = base64.b64decode(data)
        parts = []
        for i in range(0,len(raw),8000):
            if rec.AcceptWaveform(raw[i:i+8000]):
                parts.append(best_result(rec.Result()))
        parts.append(best_result(rec.FinalResult()))
        return ' '.join(filter(None,parts)).encode()
    return recognize


def wav(samples,rate):
    buf = io.BytesIO()
    with wave.open(buf,'wb') as f:
        f.setparams((1,2,rate,0,'NONE','NONE'))
        f.writeframes((np.clip(samples,-1,1)*32767).astype('<i2').tobytes())
    return buf.getvalue()


if __name__=='__main__':
    engine = sys.argv[1]
    channel = socket.socket(fileno=int(sys.argv[2]))
    process = {'piper':piper,'libra':libra,'kokoro':kokoro,'vox':vox}[engine]()
    channel.sendall(b'R')
    for line in channel.makefile('rb'):
        try:
            result = process(*json.loads(line))
            payload = result if engine=='vox' else wav(*result)
            channel.sendall(b'Y'+len(payload).to_bytes(4,'big')+payload)
        except Exception as error:
            print(engine,type(error).__name__,file=sys.stderr)
            channel.sendall(b'N')
