"""Integration checks against the isolated, writable laboratory fixtures."""
import sys, pathlib, json, tempfile, secrets, time
base=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(base.parents[2]/'freebsd-minimal/apps/app/saci/servidor'))
import remotos as r
r.executable=lambda:str(base/'bin/rclone')
import subprocess
real_run=subprocess.run
def diagnostic(*args,**kwargs):
    result=real_run(*args,**kwargs)
    if result.returncode and result.stderr:print('lab diagnostic:',result.stderr.decode(errors='replace')[-400:],flush=True)
    return result
r.subprocess.run=diagnostic
with tempfile.TemporaryDirectory(dir=base/'tmp') as temp:
    r.CONFIG=pathlib.Path(temp);r.REGISTRY=r.CONFIG/'connections.json';r.BACKUP_FILE=r.CONFIG/'backup.json'
    config=json.loads((base.parents[2]/'freebsd-minimal/apps/runtime/lab-trust/connections.json').read_text())
    for provider, c in config.items():
        if len(sys.argv)>1 and provider not in sys.argv[1:]:continue
        c={**c,'provider':provider}
        for field in ['host','endpoint']:
            if field in c:c[field]=c[field].replace('10.0.2.2','127.0.0.1')
        if provider=='sftp':c['known_hosts']=(base/'certs/known_hosts').read_text().replace('10.0.2.2','127.0.0.1')
        if provider in ['ftps','s3','webdav']:c['ca_pem']=(base/'certs/ca.pem').read_text()
        key=secrets.token_hex(12); root='@remote/'+key
        try:
            meta,session=r.compile_connection(r.Connection(**c));r.SESSION[key]=session;r.save({**r.settings(),key:meta})
            name='tribo-crud-'+key[:8]+'.txt';path=root+'/'+name
            print(provider,'create',flush=True)
            r.operation(r.RemoteOperation(action='create',path=root,name=name,content='original',confirm=True))
            print(provider,'stat',flush=True)
            item=r.item(path)
            print(provider,'write',flush=True)
            r.operation(r.RemoteOperation(action='write',path=path,content='updated text',expected_size=item['size'],expected_mtime=item['mtime'],confirm=True))
            assert r.item(path)['size']==12
            r.operation(r.RemoteOperation(action='rename',path=path,name='renamed-'+name,confirm=True))
            r.operation(r.RemoteOperation(action='delete',path=root+'/renamed-'+name,confirm=True))
            assert not any(x['name'] in (name,'renamed-'+name) for x in r.folder(root))
            print(provider,'CRUD OK',flush=True)
            if provider=='s3':
                workspace=r.CONFIG/'Workspace';(workspace/'Documents').mkdir(parents=True);(workspace/'Documents'/'backup-test.txt').write_text('backup fixture')
                r.workspace_path=lambda:workspace
                r.set_backup(r.BackupConfig(connection=key,libraries=['Documents'],prefix='test-backups',schedule_hours=1,remember=True))
                job=r.backup_run()
                for _ in range(60):
                    state=r.JOBS[job['id']]['state']
                    if state in ('done','failed'):break
                    time.sleep(.25)
                assert state=='done',state
                assert list((base/'storage/documents/test-backups').glob('*/documents/backup-test.txt'))
                print('backup S3 OK',flush=True)
                version=job['name'].split()[-1]
                assert r.backup_version(version)['completed']
                restore=r.backup_restore(r.RestoreConfig(version=version,libraries=['Documents'],confirm=True))
                for _ in range(100):
                    state=r.JOBS[restore['id']]['state']
                    if state in ('done','failed'):break
                    time.sleep(.2)
                assert state=='done',state
                assert (workspace/'Documents'/'backup-test.txt').read_text()=='backup fixture'
                assert any(x.read_text()=='backup fixture' for x in (workspace/'Documents').glob('Restaurado-*/backup-test.txt'))
                print('restauração real OK',flush=True)
                r.SESSION.clear()
                r.write_schedule({'next':time.time()-1,'state':'configured'})
                r.schedule_tick()
                for _ in range(100):
                    scheduled=[x for x in r.JOBS.values() if x.get('backup') and x['name']!=job['name']]
                    if scheduled and scheduled[-1]['state'] in ('done','failed'):break
                    time.sleep(.2)
                assert scheduled and scheduled[-1]['state']=='done',scheduled
                assert r.schedule_status()['next']>time.time()
                print('agendamento após perda da sessão, credencial privada, OK',flush=True)
        except Exception as e:print(provider,'FAIL',repr(e),flush=True)
