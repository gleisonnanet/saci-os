"""Disposable protocol servers for Saci development. Loopback only; test files only."""
import argparse
import hashlib
import os
from pathlib import Path
import socket
import stat
import threading
import sys

ROOT=Path(__file__).resolve().parent
DATA=ROOT/'storage'
USER='tribolab'
PASSWORD='tribo-lab-2026'
sys.path.insert(0,str(ROOT/'python'))

def sftp():
    import paramiko
    keyfile=ROOT/'certs'/'ssh-key'
    if not keyfile.exists():
        paramiko.RSAKey.generate(2048).write_private_key_file(str(keyfile))
        keyfile.chmod(0o600)
    key=paramiko.RSAKey.from_private_key_file(str(keyfile))
    (ROOT/'certs'/'known_hosts').write_text('[10.0.2.2]:22222 '+key.get_name()+' '+key.get_base64()+'\n[127.0.0.1]:22222 '+key.get_name()+' '+key.get_base64()+'\n')
    class Auth(paramiko.ServerInterface):
        def check_auth_password(self,user,password):
            return paramiko.AUTH_SUCCESSFUL if user==USER and password==PASSWORD else paramiko.AUTH_FAILED
        def get_allowed_auths(self,user):return 'password'
        def check_channel_request(self,kind,channel):return paramiko.OPEN_SUCCEEDED if kind=='session' else paramiko.OPEN_FAILED_ADMINISTRATIVELY_PROHIBITED
    class Files(paramiko.SFTPServerInterface):
        def path(self,value):
            p=(DATA/value.lstrip('/')).resolve()
            if not p.is_relative_to(DATA.resolve()):raise PermissionError()
            return p
        def list_folder(self,path):
            try:
                result=[]
                for p in self.path(path).iterdir():
                    if p.is_symlink():continue
                    item=paramiko.SFTPAttributes.from_stat(p.stat());item.filename=p.name;result.append(item)
                return result
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def stat(self,path):
            try:return paramiko.SFTPAttributes.from_stat(self.path(path).stat())
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        lstat=stat
        def open(self,path,flags,attr):
            try:
                p=self.path(path);fd=os.open(p,flags|os.O_NOFOLLOW,0o600)
                mode='r+b' if flags&os.O_RDWR else 'wb' if flags&os.O_WRONLY else 'rb'
                file=os.fdopen(fd,mode);handle=paramiko.SFTPHandle(flags)
                if flags&os.O_RDWR:handle.readfile=handle.writefile=file
                elif flags&os.O_WRONLY:handle.writefile=file
                else:handle.readfile=file
                return handle
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def mkdir(self,path,attr):
            try:self.path(path).mkdir();return paramiko.SFTP_OK
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def remove(self,path):
            try:self.path(path).unlink();return paramiko.SFTP_OK
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def rename(self,old,new):
            try:
                a,b=self.path(old),self.path(new)
                if b.exists():return paramiko.SFTP_FAILURE
                a.rename(b);return paramiko.SFTP_OK
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def posix_rename(self,old,new):
            try:os.replace(self.path(old),self.path(new));return paramiko.SFTP_OK
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def rmdir(self,path):
            try:self.path(path).rmdir();return paramiko.SFTP_OK
            except OSError as e:return paramiko.SFTPServer.convert_errno(e.errno or 13)
        def chattr(self,path,attr):
            # Test clients may request metadata changes. Existing timestamps are kept.
            return paramiko.SFTP_OK
    def serve(sock):
        t=paramiko.Transport(sock);t.add_server_key(key);t.set_subsystem_handler('sftp',paramiko.SFTPServer,Files)
        try:
            t.start_server(server=Auth())
            while t.is_active():threading.Event().wait(.5)
        finally:t.close()
    with socket.socket() as server:
        server.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);server.bind(('127.0.0.1',22222));server.listen(10)
        print('SFTP ready',flush=True)
        while True:
            c,_=server.accept();threading.Thread(target=serve,args=(c,),daemon=True).start()

def webdav():
    from wsgidav.wsgidav_app import WsgiDAVApp
    from cheroot.wsgi import Server
    from cheroot.ssl.builtin import BuiltinSSLAdapter
    app=WsgiDAVApp({'provider_mapping':{'/':{'root':str(DATA),'readonly':False}},
       'simple_dc':{'user_mapping':{'*':{USER:{'password':PASSWORD}}}},
       'http_authenticator':{'domain_controller':None,'accept_basic':True,'accept_digest':False,'default_to_digest':False},
       'verbose':1})
    server=Server(('127.0.0.1',18443),app)
    server.ssl_adapter=BuiltinSSLAdapter(str(ROOT/'certs/server.pem'),str(ROOT/'certs/server.key'))
    print('WebDAV ready',flush=True);server.start()

def smb():
    from impacket import smbserver,ntlm
    server=smbserver.SimpleSMBServer(listenAddress='127.0.0.1',listenPort=14445)
    server.addShare('TRIBO',str(DATA),'Tribo test data',readOnly='no')
    server.setSMB2Support(True)
    server.addCredential(USER,0,ntlm.compute_lmhash(PASSWORD),ntlm.compute_nthash(PASSWORD))
    print('SMB ready',flush=True);server.start()

def ftps():
    from pyftpdlib.authorizers import DummyAuthorizer
    from pyftpdlib.handlers import TLS_FTPHandler
    from pyftpdlib.servers import FTPServer
    a=DummyAuthorizer();a.add_user(USER,PASSWORD,str(DATA),perm='elradfmwMT')
    h=TLS_FTPHandler;h.authorizer=a;h.certfile=str(ROOT/'certs/server.pem');h.keyfile=str(ROOT/'certs/server.key')
    h.tls_control_required=True;h.tls_data_required=True
    h.passive_ports=range(21211,21221)
    print('FTPS ready',flush=True);FTPServer(('127.0.0.1',21210),h).serve_forever()

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('protocol',choices=['sftp','webdav','smb','ftps'])
    globals()[p.parse_args().protocol]()
