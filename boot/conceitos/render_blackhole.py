"""Native-resolution, seamless GLSL animation rendered offline; no ComfyUI."""
import os
os.environ.setdefault("PYOPENGL_PLATFORM","egl")
import argparse, ctypes, math, subprocess
from pathlib import Path
from OpenGL import EGL as egl, GL as gl
from OpenGL.GL.shaders import compileShader, compileProgram
from PIL import Image

here=Path(__file__).resolve().parent
p=argparse.ArgumentParser()
p.add_argument('--width',type=int,default=3840)
p.add_argument('--height',type=int,default=2160)
p.add_argument('--fps',type=int,default=24)
p.add_argument('--seconds',type=int,default=10)
p.add_argument('--preview',action='store_true')
p.add_argument('--preview-phase',type=float,default=0.0)
p.add_argument('--shader',type=Path,default=here/'black-hole.glsl')
p.add_argument('--texture',type=Path)
p.add_argument('--output',type=Path,default=here/'singularidade-4k.mp4')
a=p.parse_args()
w,h=a.width,a.height
try:
    from OpenGL.EGL.EXT.platform_device import EGL_PLATFORM_DEVICE_EXT
    from OpenGL.EGL.EXT.platform_base import eglGetPlatformDisplayEXT
    from OpenGL.EGL.EXT.device_base import eglQueryDevicesEXT, EGLDeviceEXT
    number=egl.EGLint()
    assert eglQueryDevicesEXT(0,None,number) and number.value>0
    devices=(EGLDeviceEXT*number.value)()
    assert eglQueryDevicesEXT(number.value,devices,number)
    display=eglGetPlatformDisplayEXT(EGL_PLATFORM_DEVICE_EXT,devices[0],None)
except Exception:
    display=egl.eglGetDisplay(egl.EGL_DEFAULT_DISPLAY)
major,minor=egl.EGLint(),egl.EGLint()
assert egl.eglInitialize(display,major,minor)
assert egl.eglBindAPI(egl.EGL_OPENGL_API)
attrs=(egl.EGLint*15)(egl.EGL_SURFACE_TYPE,egl.EGL_PBUFFER_BIT,egl.EGL_RENDERABLE_TYPE,egl.EGL_OPENGL_BIT,egl.EGL_RED_SIZE,8,egl.EGL_GREEN_SIZE,8,egl.EGL_BLUE_SIZE,8,egl.EGL_ALPHA_SIZE,8,egl.EGL_DEPTH_SIZE,0,egl.EGL_NONE)
conf=egl.EGLConfig();count=egl.EGLint()
assert egl.eglChooseConfig(display,attrs,ctypes.byref(conf),1,count) and count.value
surface=egl.eglCreatePbufferSurface(display,conf,(egl.EGLint*5)(egl.EGL_WIDTH,w,egl.EGL_HEIGHT,h,egl.EGL_NONE))
context=egl.eglCreateContext(display,conf,egl.EGL_NO_CONTEXT,(egl.EGLint*1)(egl.EGL_NONE))
assert egl.eglMakeCurrent(display,surface,surface,context)
print(gl.glGetString(gl.GL_RENDERER).decode(),flush=True)
v='''#version 330 core
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0.0,1.0);}
'''
program=compileProgram(compileShader(v,gl.GL_VERTEX_SHADER),compileShader(a.shader.read_text(),gl.GL_FRAGMENT_SHADER))
gl.glUseProgram(program)
if a.texture:
    image=Image.open(a.texture).convert("RGB").transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    tex=gl.glGenTextures(1); gl.glActiveTexture(gl.GL_TEXTURE0); gl.glBindTexture(gl.GL_TEXTURE_2D,tex)
    gl.glPixelStorei(gl.GL_UNPACK_ALIGNMENT,1)
    gl.glTexImage2D(gl.GL_TEXTURE_2D,0,gl.GL_RGB8,image.width,image.height,0,gl.GL_RGB,gl.GL_UNSIGNED_BYTE,image.tobytes())
    gl.glTexParameteri(gl.GL_TEXTURE_2D,gl.GL_TEXTURE_MIN_FILTER,gl.GL_LINEAR)
    gl.glTexParameteri(gl.GL_TEXTURE_2D,gl.GL_TEXTURE_MAG_FILTER,gl.GL_LINEAR)
    gl.glTexParameteri(gl.GL_TEXTURE_2D,gl.GL_TEXTURE_WRAP_S,gl.GL_CLAMP_TO_EDGE)
    gl.glTexParameteri(gl.GL_TEXTURE_2D,gl.GL_TEXTURE_WRAP_T,gl.GL_CLAMP_TO_EDGE)
    gl.glUniform1i(gl.glGetUniformLocation(program,"art"),0)

vao=gl.glGenVertexArrays(1);gl.glBindVertexArray(vao)
gl.glViewport(0,0,w,h)
gl.glUniform2f(gl.glGetUniformLocation(program,'resolution'),w,h)
phase=gl.glGetUniformLocation(program,'phase')
gl.glPixelStorei(gl.GL_PACK_ALIGNMENT,1)
def render(i,total):
    gl.glUniform1f(phase,2*math.pi*i/total)
    gl.glDrawArrays(gl.GL_TRIANGLES,0,3)
    return gl.glReadPixels(0,0,w,h,gl.GL_RGB,gl.GL_UNSIGNED_BYTE)
try:
    if a.preview:
        raw=render(a.preview_phase*240,240)
        Image.frombytes('RGB',(w,h),raw).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(a.output)
    else:
        total=a.fps*a.seconds
        cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(a.fps),'-i','-','-vf','vflip','-c:v','h264_nvenc','-preset','p6','-cq','18','-b:v','0','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(a.output)]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
            for i in range(total):
                proc.stdin.write(render(i,total))
                if i%24==0:print(f'{i}/{total}',flush=True)
            proc.stdin.close()
            if proc.wait():raise RuntimeError('Video encoder failed')
        print(a.output,flush=True)
finally:
    egl.eglMakeCurrent(display,egl.EGL_NO_SURFACE,egl.EGL_NO_SURFACE,egl.EGL_NO_CONTEXT)
    egl.eglDestroyContext(display,context);egl.eglDestroySurface(display,surface);egl.eglTerminate(display)
