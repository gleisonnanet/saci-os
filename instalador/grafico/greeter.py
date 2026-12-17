"""Launch a disposable, unprivileged Firefox greeter before the user session."""
import json
import os
from pathlib import Path
import pwd
import re
import secrets
import shutil
import signal
import subprocess
import tempfile
import time

STATE = Path('/var/run/tribo-greeter')
ACTIVE = Path('/var/run/tribo-session-active')
SESSION = Path('/etc/saci-session-user')


DEFAULT = Path('/var/db/tribo-default-user')
POLICY = Path('/var/db/tribo-session.json')


def save_account(path, name):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode='w', delete=False) as output:
        output.write(name+'\n')
        output.flush()
        os.fchmod(output.fileno(), 0o644)
        os.fsync(output.fileno())
    os.replace(output.name, path)
    directory = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def automatic_account():
    if os.environ.get('TRIBO_REQUIRE_LOGIN'):
        return None
    try:
        config = json.loads(POLICY.read_text())
    except FileNotFoundError:
        config = {}
    except (OSError, ValueError):
        return None
    if not isinstance(config, dict) or config.get('autologin', True) is not True:
        return None
    name = config.get('autologin_user')
    try:
        if name is None:
            name = DEFAULT.read_text().strip()
        if not isinstance(name, str) or not re.fullmatch(r'[a-zA-Z0-9_-]+', name):
            return None
        account = pwd.getpwnam(name)
        home = Path(account.pw_dir)
        if account.pw_uid and home == Path('/home')/name/'system' and home.is_dir():
            return name
    except (KeyError, OSError, UnicodeError):
        pass
    return None


def activate(name):
    account = pwd.getpwnam(name)
    if not account.pw_uid or not account.pw_dir.startswith('/home/') or not Path(account.pw_dir).is_dir():
        raise ValueError('Invalid desktop user')
    save_account(SESSION, name)
    grant = Path('/var/run/tribo-session-grant')
    grant.unlink(missing_ok=True)
    grant.touch(mode=0o600)
    grant.write_text(secrets.token_urlsafe(32))
    Path('/var/run/tribo-session-generation').unlink(missing_ok=True)
    ACTIVE.touch(mode=0o600)


def main():
    name = automatic_account()
    if name:
        activate(name)
        return
    STATE.mkdir(mode=0o700, exist_ok=True)
    result = STATE/'account'
    result.unlink(missing_ok=True)
    challenge = secrets.token_urlsafe(32)
    (STATE/'challenge').write_text(challenge)
    guest = pwd.getpwnam('nobody')
    with tempfile.TemporaryDirectory(prefix='tribo-greeter-') as directory:
        home = Path(directory)
        profile = home/'profile'
        profile.mkdir()
        language = os.environ.get('LANG','pt_BR').split('_')[0]
        language = language if language in ('pt','en','es') else 'pt'
        preferences = {
            'browser.startup.homepage_override.mstone':'ignore',
            'startup.homepage_welcome_url':'', 'startup.homepage_welcome_url.additional':'',
            'browser.aboutwelcome.enabled':False,'browser.startup.firstrunSkipsHomepage':True,
            'datareporting.policy.dataSubmissionPolicyBypassNotification':True,
            'browser.shell.checkDefaultBrowser':False,'intl.accept_languages':language,
            'toolkit.legacyUserProfileCustomizations.stylesheets':True,
        }
        (profile/'user.js').write_text(''.join(f'user_pref({json.dumps(k)}, {json.dumps(v)});\n' for k,v in preferences.items()))
        chrome = profile/'chrome'
        chrome.mkdir()
        (chrome/'userChrome.css').write_text('#navigator-toolbox,#sidebar-main,#sidebar-box,#browser-bottombox{display:none!important}#tabbrowser-tabpanels .browserContainer{border-block-start:none!important;--content-area-start-radius:0px!important}')
        auth = home/'.Xauthority'
        shutil.copyfile(os.environ['XAUTHORITY'],auth)
        auth.chmod(0o600)
        for item in (home,profile,auth):
            os.chown(item, guest.pw_uid, guest.pw_gid)
        url = 'http://127.0.0.1:8000/login/?lang='+language+'#'+challenge
        process = subprocess.Popen(['/usr/local/lib/firefox/firefox','--no-remote','--profile',str(profile),'--kiosk',url],
            env=dict(os.environ, HOME=directory,XAUTHORITY=str(auth),USER='nobody',LOGNAME='nobody'),
            user=guest.pw_uid,group=guest.pw_gid,extra_groups=[],start_new_session=True)
        try:
            while not result.exists():
                if process.poll() is not None:
                    raise RuntimeError('Greeter exited before authentication')
                time.sleep(.15)
            name=result.read_text().strip()
        finally:
            if process.poll() is None:
                os.killpg(process.pid,signal.SIGTERM)
                try:process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid,signal.SIGKILL)
                    process.wait()
        activate(name)
        shutil.rmtree(STATE)


if __name__=='__main__':
    main()
