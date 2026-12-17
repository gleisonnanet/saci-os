"""Run on the installed Tribo with the inference worker already running."""
import json
import tempfile
import subprocess
import tribo_ai as ai

cases = [('Olá, o que você faz?', 'pt'), ('How much disk space is free?', 'en'),
         ('¿Qué hora es en Madrid?', 'es'), ('Há quanto tempo está ligado?', 'pt')]
with tempfile.TemporaryDirectory() as d:
    ai.ROOT = ai.Path(d)
    for text, lang in cases:
        turn = ai.Turn(text=text, language=lang)
        print(json.dumps(ai.reply('qa', turn), ensure_ascii=False))
    phrase = 'Como anda a folga do cofre digital?'
    ai.memory('qa', phrase, 'storage')
    out = ai.reply('qa', ai.Turn(text=phrase))
    assert out['source']=='memory' and out['action']=='storage'
    assert not ai.memory('other', phrase)
    assert not ai.memory('qa', phrase,'forget')
    print(json.dumps(out, ensure_ascii=False))
    pid = ai.Path('/var/run/tribo-worker.pid').read_text().strip()
    print('RSS KiB',subprocess.check_output(['ps','-o','rss=','-p',pid],text=True).strip())
