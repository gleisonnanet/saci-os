#!/usr/bin/env python3
"""Captura o framebuffer da VM local iniciada pelo start-vm.sh."""
import json
import os
from pathlib import Path
import socket
import sys
from tempfile import TemporaryDirectory

def capture():
    runtime = Path(os.environ['XDG_RUNTIME_DIR'])/'saci-suporte'
    with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as client:
        client.settimeout(10)
        client.connect(str(runtime/'qmp.sock'))
        with client.makefile('rwb') as stream:
            def command(name, args):
                stream.write(json.dumps({'execute':name,'arguments':args,'id':name}).encode()+b'\n')
                stream.flush()
                while True:
                    line=stream.readline()
                    if not line:
                        raise RuntimeError('Conexão encerrada.')
                    data=json.loads(line)
                    if data.get('id')==name:
                        if 'error' in data:
                            raise RuntimeError(data['error']['desc'])
                        return
            if 'QMP' not in json.loads(stream.readline()):
                raise RuntimeError('Monitor QEMU indisponível.')
            command('qmp_capabilities',{})
            with TemporaryDirectory(dir=runtime) as temp:
                image=Path(temp)/'tela.png'
                command('screendump',{'filename':str(image),'format':'png'})
                with image.open('rb') as file:
                    if file.read(8)!=b'\x89PNG\r\n\x1a\n':
                        raise RuntimeError('Captura inválida.')
                image.replace(runtime/'tela.png')
            print(runtime/'tela.png')

if __name__=='__main__':
    try:
        capture()
    except (KeyError,OSError,ValueError,RuntimeError) as exc:
        sys.exit(f'Captura indisponível: {exc}. Inicie a VM pelo start-vm.sh.')
