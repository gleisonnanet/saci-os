"""Read/write supported libinput properties through XInput2, in a session subprocess."""
import ctypes as c
import json
import sys

P = c.c_void_p
I = c.c_int
A = c.c_ulong

class Device(c.Structure):
    _fields_ = [('id', I), ('name', c.c_char_p), ('use', I), ('attachment', I),
                ('enabled', I), ('count', I), ('classes', P)]

x = c.CDLL('libX11.so.6')
xi = c.CDLL('libXi.so.6')
x.XOpenDisplay.restype = P
x.XInternAtom.restype = A
xi.XIQueryDevice.restype = c.POINTER(Device)
d = P(x.XOpenDisplay(None))
if not d:
    sys.exit(1)

def prop(device, label, kind, new):
    atom = A(x.XInternAtom(d, label.encode(), 1))
    if not atom.value:
        return None
    typ, fmt, count, left, ptr = A(), I(), A(), A(), P()
    code = xi.XIGetProperty(d, device, atom, c.c_long(0), c.c_long(1), 0, A(0),
                            c.byref(typ), c.byref(fmt), c.byref(count), c.byref(left), c.byref(ptr))
    if code or not ptr.value:
        return None
    try:
        if count.value != 1 or fmt.value != c.sizeof(kind)*8:
            return None
        if new is not None:
            val = kind(new)
            xi.XIChangeProperty(d, device, atom, typ, fmt, 0, c.byref(val), 1)
            x.XSync(d, 0)
            return prop(device, label, kind, None)
        return c.cast(ptr, c.POINTER(kind)).contents.value
    finally:
        x.XFree(ptr)

params = json.loads(sys.argv[1])
count = I()
devices = xi.XIQueryDevice(d, 0, c.byref(count))
result = []
for device in devices[:count.value]:
    if device.use != 3 or not device.enabled:
        continue
    name = device.name.decode(errors='replace')
    values = params.get(name, {})
    data = {'name': name}
    for key, label, kind in [('speed','libinput Accel Speed',c.c_float),
                             ('natural','libinput Natural Scrolling Enabled',c.c_ubyte),
                             ('left','libinput Left Handed Enabled',c.c_ubyte),
                             ('tap','libinput Tapping Enabled',c.c_ubyte)]:
        value = prop(device.id, label, kind, values.get(key))
        if value is not None:
            data[key] = round(value, 2) if key == 'speed' else bool(value)
    if len(data)>1:
        result.append(data)
xi.XIFreeDeviceInfo(devices)
x.XCloseDisplay(d)
print(json.dumps(result))
