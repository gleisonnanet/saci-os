"""FreeBSD HDA jack detection. Never infer a connector from the PCM ordinal."""
import re
import subprocess
import time

_cache = {}


def sysctl(key):
    return subprocess.check_output(['/sbin/sysctl','-n',key], timeout=1,
                                   stderr=subprocess.DEVNULL, text=True).strip()


def detect(dev):
    path = dev.get('properties', {}).get('device.string','')
    pcm = re.fullmatch(r'/dev/dsp(\d+)',path)
    if not pcm or 'HDMI' not in dev['description'].upper():
        return None
    try:
        key = 'dev.pcm.'+pcm[1]
        codec = sysctl(key+'.%parent')
        location = sysctl(key+'.%location')
        pin = re.search(r'\bnid=(\d+)',location)
        if not pin or not re.fullmatch(r'hdaa\d+',codec):
            return None
        now = time.monotonic()
        if now-_cache.get(codec,(-100,{}))[0] > 15:
            parent = codec
            for prefix in ('hdacc','hdac'):
                parent = sysctl('dev.'+re.sub(r'(\d+)$',r'.\1',parent)+'.%parent')
                if not re.fullmatch(prefix+r'\d+',parent):
                    return None
            sysctl('dev.hdac.'+parent[4:]+'.pindump=1')
            log = subprocess.check_output(['/sbin/dmesg'], timeout=2, text=True,errors='replace')
            block = log.rpartition(codec+': Dumping AFG pins:')[2]
            states = {}
            node = None
            for line in block.splitlines():
                if not line.startswith(codec+':'):
                    continue
                if 'NumGPIO=' in line:
                    break
                match = re.match(r'\w+:\s+(\d+)\s+[0-9a-fA-F]{8}\s',line)
                if match:
                    node = match[1]
                sense = re.search(r'Sense: 0x[0-9a-fA-F]+ \((connected|disconnected)[,)]',line)
                if node and sense:
                    # Firmware framebuffer can leave HDA sense at the all-ones sentinel.
                    if '0x7fffffff' in line.lower() or ('disconnected' in line and 'ELD valid' in line):
                        node = None
                        continue
                    states[node] = sense[1]=='connected'
                    node = None
            _cache[codec] = now, states
        return _cache[codec][1].get(pin[1])
    except (OSError,subprocess.SubprocessError,ValueError):
        return None
