"""Keep the kiosk display awake and apply the configured keyboard state."""
import json
from pathlib import Path
import subprocess

POLICY = Path('/var/db/tribo-session.json')


class SessionPolicy:
    def __init__(self):
        self.stamp = None

    def apply(self, initial=False):
        if initial:
            xset = '/usr/local/bin/xset'
            subprocess.run([xset, 's', 'off'], check=False)
            status = subprocess.run([xset, 'q'], capture_output=True, check=False)
            if b'DPMS is ' in status.stdout:
                subprocess.run([xset, '-dpms'], check=False)
        try:
            stamp = POLICY.stat().st_mtime_ns
        except FileNotFoundError:
            stamp = 0
        if stamp == self.stamp:
            return
        config = json.loads(POLICY.read_text()) if stamp else {}
        subprocess.run(['/usr/local/bin/numlockx', 'on' if config.get('numlock', True) else 'off'], check=False)
        self.stamp = stamp
