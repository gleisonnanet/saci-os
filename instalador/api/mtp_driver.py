"""Bounded native MTP storage availability probe. Executed in a separate process."""
import ctypes as C
import json
import os
import sys

P=C.POINTER
U16=C.c_uint16;U32=C.c_uint32;U64=C.c_uint64
class Entry(C.Structure):
    _fields_=[('vendor',C.c_char_p),('vid',U16),('product',C.c_char_p),('pid',U16),('flags',U32)]
class Raw(C.Structure):
    _fields_=[('entry',Entry),('bus',U32),('address',C.c_uint8)]
class Storage(C.Structure):pass
Storage._fields_=[('id',U32),('stype',U16),('fstype',U16),('access',U16),('capacity',U64),('free',U64),('objects',U64),('label',C.c_char_p),('identifier',C.c_char_p),('next',P(Storage)),('prev',P(Storage))]
class Device(C.Structure):
    _fields_=[('bits',C.c_uint8),('params',C.c_void_p),('usbinfo',C.c_void_p),('storage',P(Storage))]
def txt(v):return v.decode('utf-8','replace') if v else ''
def bind(lib,name,types,result):
    f=getattr(lib,name);f.argtypes=types;f.restype=result;return f

def execute(action,index=0):
    lib=C.CDLL('libmtp.so.9')
    init=bind(lib,'LIBMTP_Init',[],None);init()
    detect=bind(lib,'LIBMTP_Detect_Raw_Devices',[P(P(Raw)),P(C.c_int)],C.c_int)
    open_dev=bind(lib,'LIBMTP_Open_Raw_Device_Uncached',[P(Raw)],P(Device))
    release=bind(lib,'LIBMTP_Release_Device',[P(Device)],None)
    getstorage=bind(lib,'LIBMTP_Get_Storage',[P(Device),C.c_int],C.c_int)
    raw=P(Raw)();count=C.c_int()
    status=detect(C.byref(raw),C.byref(count))
    if status or count.value<=0:
        if action=='scan':return []
        raise RuntimeError('Nenhum dispositivo MTP acessível.')
    if action=='scan':
        return [{'index':i,'label':' '.join(x for x in (txt(raw[i].entry.vendor),txt(raw[i].entry.product)) if x) or 'Telefone MTP'} for i in range(min(count.value,16))]
    if index<0 or index>=count.value:raise RuntimeError('Telefone desconectado.')
    dev=open_dev(C.byref(raw[index]))
    if not dev:raise RuntimeError('Não foi possível abrir a sessão MTP. Desbloqueie o telefone.')
    try:
        if action=='storage':
            if getstorage(dev,0)!=0:raise RuntimeError('Armazenamento MTP indisponível.')
            result=[];storage_ptr=dev.contents.storage
            while storage_ptr and len(result)<32:
                x=storage_ptr.contents;result.append({'id':int(x.id),'name':txt(x.label) or 'Armazenamento interno','size':int(x.capacity),'free':int(x.free)});storage_ptr=x.next
            if not result:raise RuntimeError('Nenhum armazenamento foi disponibilizado pelo telefone.')
            return result
        raise RuntimeError('Operação inválida.')
    finally:release(dev)

if __name__=='__main__':
    try:
        values=json.loads(sys.argv[1]);print(json.dumps({'ok':True,'data':execute(**values)},ensure_ascii=False))
    except Exception as e:print(json.dumps({'ok':False,'error':str(e)},ensure_ascii=False));sys.exit(1)
