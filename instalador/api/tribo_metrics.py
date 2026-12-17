"""FreeBSD desktop metrics, shared by local and authenticated remote clients."""
import os
import platform
import re
import shutil
import subprocess
import threading
import time
from fastapi import HTTPException

_lock = threading.Lock()
_sample = None
_result = None


def command(*args):
    return subprocess.check_output(args, text=True, timeout=3, env={'LC_ALL':'C'})


def counters():
    lines=command('/sbin/sysctl','-n','hw.physmem','hw.pagesize','vm.stats.vm.v_free_count',
                  'kern.boottime','kern.cp_times').splitlines()
    total, page, free=map(int,lines[:3])
    boot=int(re.search(r'sec = (\d+)',lines[3])[1])
    ticks=list(map(int,lines[4].split()))
    if not ticks or len(ticks)%5:
        raise ValueError('cpu counters')
    rx=tx=0
    for line in command('/usr/bin/netstat','-ibnW').splitlines():
        fields=line.split()
        if len(fields)>=11 and fields[2].startswith('<Link#') and not fields[0].startswith('lo'):
            rx+=int(fields[-5])
            tx+=int(fields[-2])
    return time.monotonic(),ticks,rx,tx,total,free*page,boot


def processes():
    rows=[]
    for line in command('/bin/ps','-ax','-o','pid=','-o','pcpu=','-o','rss=','-o','comm=').splitlines():
        fields=line.split(None,3)
        if len(fields)==4 and fields[3] != 'idle':
            rows.append(dict(pid=int(fields[0]),cpu=float(fields[1]),memory=int(fields[2])*1024,
                             name=os.path.basename(fields[3])[:80]))
    return sorted(rows,key=lambda row:row['cpu'],reverse=True)


def sample():
    global _sample,_result
    with _lock:
        if _result and time.monotonic()-_sample[0]<1:
            return _result
        try:
            if not _sample:
                _sample=counters()
                time.sleep(.12)
            now,ticks,rx,tx,total,free,boot=counters()
            elapsed=max(.001,now-_sample[0])
            delta=[max(0,n-old) for n,old in zip(ticks,_sample[1])]
            cores=[]
            for i in range(0,len(delta),5):
                busy=sum(delta[i:i+4])
                cores.append(round(100*busy/max(1,busy+delta[i+4]),1))
            disk=shutil.disk_usage('/')
            tasks=processes()
            data=dict(host=platform.node(),uptime=max(0,int(time.time()-boot)),processes=len(tasks),
                      cpu=dict(count=len(cores),cores=cores,percent=round(sum(cores)/len(cores),1)),
                      memory=dict(total=total,used=total-free,percent=round(100*(total-free)/total,1)),
                      disk=dict(total=disk.total,used=disk.used,percent=round(100*disk.used/disk.total,1)),
                      network=dict(total_recv=rx,total_sent=tx,recv=max(0,int((rx-_sample[2])/elapsed)),
                                   sent=max(0,int((tx-_sample[3])/elapsed))))
        except (OSError,ValueError,IndexError,AttributeError,ArithmeticError,subprocess.SubprocessError) as exc:
            raise HTTPException(503,'metrics_unavailable') from exc
        _sample=(now,ticks,rx,tx)
        _result=data,tasks
        return _result
