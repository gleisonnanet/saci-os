#version 330 core
uniform vec2 resolution;
uniform float phase;
out vec4 fragColor;

const float PI=3.14159265359;
mat2 rot(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
float hash(vec2 p){
    p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y);
}
float noise(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p){
    float h=0.0, amp=.53;
    for(int j=0;j<5;j++){h+=amp*noise(p);p=rot(.67)*p*2.03+vec2(4.2,9.1);amp*=.49;}
    return h;
}
vec3 horizon(vec2 p,float t){
    const float radius=.223;
    float r=length(p);
    if(r<.187 || r>.47) return vec3(0);
    float a=atan(p.y,p.x);
    float orbit=a-t;
    vec2 angular=vec2(cos(orbit),sin(orbit));
    float turbulence=fbm(angular*5.8+vec2(cos(t),sin(t))*.75);
    float wave=.018*(turbulence-.5)+.0055*sin(5*a+2*t)+.003*sin(11*a-3*t);
    float R=radius+wave;
    float d=r-R;
    // Differential angular flow pulls the luminous gas towards the horizon.
    float spiral=orbit+6.0*log(max(r,.18)/radius);
    vec2 path=vec2(cos(spiral),sin(spiral));
    vec2 warp=vec2(fbm(path*7.0+vec2(d*41.0,-d*27.0)),
                   fbm(path*8.0+vec2(-d*37.0,d*34.0)+14.0));
    float filament=fbm(path*16.0 + vec2(d*92.0,d*61.0) + warp*2.7);
    float filaments=pow(clamp((filament-.16)*1.55,0.0,1.0),2.0);
    float coarse=fbm(path*4.2+vec2(d*24.0,d*13.0)+warp);
    float edgeStrength=.25+.75*pow(clamp(coarse*1.23,0.0,1.0),1.4);
    float inner=exp(-pow(d/.0045,2.0));
    float edge=exp(-pow(d/.013,2.0))*edgeStrength;
    float halo=exp(-max(d,0.0)*25.0)*smoothstep(-.008,.007,d);
    float gas=halo*filaments*(.30+coarse);
    // A second independently moving flow field changes the geometry, not
    // merely the illumination. Ribbons stretch and dissolve into the void.
    float trail=fbm(path*9.0+vec2(d*32.0+3.0*sin(t+a),d*42.0)+warp*3.1);
    float cloud=exp(-max(d,0.0)*14.0)*smoothstep(.012,.04,d)
               *pow(clamp((trail-.33)*1.9,0.0,1.0),2.5);
    float pulse=.55+.45*sin(a*3.0+t*2.0+warp.x*6.0);
    float wisps=exp(-max(d,0.0)*20.0)*smoothstep(.01,.03,d)
              *pow(max(0.0,filament-.43),3.0)*5.0;
    float visibility=smoothstep(-.011,-.001,d)*(1.0-smoothstep(.125,.21,d));
    vec3 c=vec3(.015,.11,.33)*halo*.18;
    c+=vec3(.016,.27,.74)*gas*2.9;
    c+=vec3(.015,.12,.60)*cloud*(.42+.58*pulse)*1.8;
    c+=vec3(.008,.12,.48)*wisps*1.5;
    c+=vec3(.06,.42,.92)*edge*.88;
    c+=vec3(.45,.80,1.0)*inner*edgeStrength*.9;
    // A broken, flowing edge rather than a solid torus.
    c*=visibility;
    return c;
}
void main(){
    vec2 uv=gl_FragCoord.xy/resolution;
    vec2 p=(uv-.5)*vec2(resolution.x/resolution.y,1.0);
    p.y-=.04;
    vec3 c=horizon(p,phase);
    // Near-black liquid suggests a reflected horizon. Its ripples deform and
    // drift in space rather than rotating a static photograph.
    const float water=-.25;
    if(p.y<water){
        float depth=water-p.y;
        float rip=.012*sin(depth*100.0+phase*3.0)+.007*sin(depth*173.0-phase*2.0+p.x*22.0);
        vec2 reflected=vec2(p.x+rip,water+depth*1.95);
        vec3 refl=horizon(reflected,phase-.2);
        float ripple=.22+.78*pow(.5+.5*sin(depth*145.0+phase*4.0),3.0);
        c+=refl*.29*ripple*exp(-depth*13.0)*smoothstep(0.0,.014,depth);
    }
    // Black field, no visible metal, no text and no constant background tint.
    c=1.0-exp(-c*1.35);
    c=pow(max(c,vec3(0)),vec3(.91));
    fragColor=vec4(clamp(c,0.0,1.0),1.0);
}
