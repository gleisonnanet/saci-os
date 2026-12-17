"""Official, pinned browser distributions. Never run upstream build scripts."""
from pathlib import Path
import json, subprocess, tarfile, hashlib, os
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parent / 'cache/libs'
LIBS = {
    'three.js': ('mrdoob', 'ab9d9c0d294a0c6dcd615af0fa552e56b60fc717', ['build','examples/jsm']),
    'litegraph.js': ('jagenjo', '0555a2f2a3df5d4657593c6d45eb192359888195', ['build','css']),
}

def prepare(name):
    owner, revision, paths = LIBS[name]
    url = f'https://github.com/{owner}/{name}.git'
    lock = json.loads(Path(__file__).with_name('libs.lock.json').read_text())
    expected = next(item for item in lock if item['name'] == name)
    archive = ROOT/(name+'.txz')
    if expected['commit'] != revision or expected['source'] != url:
        raise ValueError('Revise o arquivo libs.lock.json')
    if archive.exists() and hashlib.sha256(archive.read_bytes()).hexdigest() == expected['sha256']:
        return expected
    repo = ROOT/name
    def git(*args):
        return subprocess.check_output(['git','-C',repo,*args])
    if not repo.exists():
        subprocess.run(['git','clone','--depth=1',url,repo],check=True)
    if git('remote','get-url','origin').decode().strip() != url:
        raise ValueError(name)
    if git('rev-parse','HEAD').decode().strip()!=revision:
        git('fetch','--depth=1','origin',revision)
    data = git('archive','--prefix='+name+'/',revision,'--','LICENSE','package.json',*paths)
    tmp = archive.with_suffix('.partial')
    with tmp.open('wb') as out:
        subprocess.run(['xz','-9e','-T1','-c'], input=data,stdout=out,check=True)
    if hashlib.sha256(tmp.read_bytes()).hexdigest() != expected['sha256']:
        raise ValueError('SHA-256 inesperado: '+name)
    os.replace(tmp,archive)
    with tarfile.open(archive) as tar:
        if any(not (x.isfile() or x.isdir()) for x in tar):
            raise ValueError('Links não permitidos')
    return expected

def bundle():
    ROOT.mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        manifest = list(pool.map(prepare,LIBS))
    (ROOT/'manifest.json').write_text(json.dumps(manifest,indent=2))
    return [ROOT/x for x in ('manifest.json','three.js.txz','litegraph.js.txz')]

if __name__=='__main__':
    print(bundle())
