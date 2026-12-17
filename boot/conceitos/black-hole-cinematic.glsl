#version 330 core
uniform vec2 resolution;
uniform float phase;
out vec4 fragColor;
const float PI=3.14159265359;
mat2 R(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fb(vec2 p){
  float v=0.,a=.52;
  for(int i=0;i<6;i++){v+=a*n(p);p=R(.63)*p*2.02+vec2(7.1,3.3);a*=.50;}
  return v;
}
vec3 plasma(vec2 p,float t){
  const float radius=.226;
  float r=length(p);
  if(r<.204 || r>.52)return vec3(0);
  float a=atan(p.y,p.x),d=r-radius;
  // Flow field is twisted in radius and independently advected in two layers.
  // No metallic object and no fixed image: the glowing structure is generated.
  float theta=a-t+3.2*log(max(r,.195)/radius);
  vec2 q=vec2(cos(theta),sin(theta))*(3.0+r*12.5);
  vec2 time=vec2(cos(t),sin(t));
  vec2 warp=vec2(fb(q*1.2+time*1.5),fb(q*1.25-time*1.4+13.2))-.5;
  float f1=fb(q*1.85+warp*4.3+vec2(d*21.,d*15.));
  float f2=fb(q*3.2+warp*5.7+vec2(d*32.,-d*29.)+.5*time);
  float f3=fb(q*.7+vec2(d*12.,-d*18.)+warp*2.0);
  float turbulent=.0038*sin(7.*a+2.*t)+.0028*sin(13.*a-3.*t)+.0048*(f1-.5);
  float rim=r-radius-turbulent;
  float exterior=smoothstep(-.006,.003,rim)*(1.-smoothstep(.145,.285,rim));
  float shoulder=exp(-max(rim,0.)*19.0);
  float swirls=pow(clamp((f2-.28)*1.8,0.,1.),2.3);
  float cloud=pow(clamp((f1-.27)*1.65,0.,1.),1.7);
  // Smooth vapor folds and wider, more organic filaments.
  float wisps=exp(-max(rim,0.)*12.0)*smoothstep(.008,.025,rim)
       *pow(clamp((f3+.45*f1-.45)*1.55,0.,1.),3.4);
  float lobe=.56+.44*pow(.5+.5*cos(a-.7+sin(t)*.4),1.6);
  float heat=.35+.65*pow(clamp((f1-.13)*1.4,0.,1.),1.45);
  float thin=exp(-pow(rim/.0032,2.0));
  float wide=exp(-pow(rim/.013,2.0));
  vec3 c=vec3(.003,.025,.105)*shoulder*.7;
  c+=vec3(.008,.084,.34)*wisps*3.4;
  c+=vec3(.012,.22,.71)*shoulder*cloud*lobe*1.35;
  c+=vec3(.025,.31,.92)*shoulder*swirls*1.2;
  c+=vec3(.08,.42,.95)*wide*heat*.80;
  c+=vec3(.53,.79,1.00)*thin*heat*1.1;
  return c*exterior;
}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 p=(uv-.5)*vec2(resolution.x/resolution.y,1.);
  p.y-=.065;
  float t=phase;
  vec3 c=plasma(p,t);
  // A black liquid plane below the horizon, catching only the blue light.
  float water=-.247;
  if(p.y<water){
      float z=water-p.y;
      float a=sin(z*88.0-t*3.0+p.x*9.0)+.5*sin(z*142.0+t*2.0-p.x*17.0);
      float shift=(.006+.028*z)*a;
      vec2 rp=vec2(p.x+shift,water+z*1.42);
      vec3 refl=plasma(rp,t-.12);
      float ripple=.16+.84*pow(.5+.5*sin(z*125.0+t*3.0+fb(vec2(p.x*12.,z*24.))*5.0),3.0);
      float fade=exp(-z*11.5)*smoothstep(0.,.007,z);
      c+=refl*.42*ripple*fade;
      // Restrained horizontal light bleeding into a dark water surface.
      float glow=exp(-p.x*p.x/(.042+z*.11))*exp(-z*19.);
      c+=vec3(.001,.012,.048)*glow*ripple*.65;
  }
  // A natural exposure shoulder. Pure black remains pure black.
  c=1.-exp(-c*1.25);
  c=pow(max(c,vec3(0)),vec3(.98));
  fragColor=vec4(clamp(c,0.,1.),1.);
}
