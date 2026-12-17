#version 330 core
uniform vec2 resolution;
uniform float phase;
uniform sampler2D art;
out vec4 fragColor;

const float PI=3.14159265359;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
float fbm(vec2 p){float v=0.,a=.52;for(int i=0;i<5;i++){v+=a*noise(p);p=rot(.62)*p*2.03+vec2(7.1,3.3);a*=.49;}return v;}
vec3 scene(vec2 uv){
    return texture(art,clamp(uv,vec2(0),vec2(1))).rgb;
}
void main(){
    vec2 uv=gl_FragCoord.xy/resolution;
    vec2 center=vec2(.500,.585);
    float ratio=resolution.x/resolution.y;
    vec2 p=(uv-center)*vec2(ratio,1.);
    float a=atan(p.y,p.x),r=length(p);
    float t=phase;
    vec2 cycle=vec2(cos(t),sin(t));
    const float radius=.143;
    // Deform the plasma at several spatial scales. The dark event horizon stays
    // dark; wisps stretch, fold and flow with differential angular velocity.
    float ring=exp(-pow((r-radius)/.085,2.));
    float plume=smoothstep(.13,.20,r)*(1.-smoothstep(.42,.60,r));
    float ang=.10*sin(t+3.0*a+14.0*r)+.065*sin(2.0*t-6.0*a-11.0*r);
    float rr=r+.0035*ring*sin(8.0*a+2.0*t)+.007*plume*sin(3.0*a-2.*t+20.0*r);
    vec2 q=vec2(cos(a+ang*plume),sin(a+ang*plume))*rr;
    vec2 turbulence=vec2(fbm(q*19.0+cycle*1.6),fbm(q*19.0-cycle*1.7+11.3))-.5;
    vec2 small=vec2(fbm(q*43.0+cycle*2.2+3.6),fbm(q*43.0-cycle*2.2+21.1))-.5;
    q+=(turbulence*.065+small*.021)*plume;
    vec2 coord=center+q/vec2(ratio,1.);
    // Transition smoothly from volumetric material above to liquid reflection
    // below the waterline. The latter has traveling, non-rigid ripples.
    float water=1.-.655;
    float lower=1.-smoothstep(water-.025,water+.025,uv.y);
    float depth=max(water-uv.y,0.);
    float ripple=sin(depth*115.0-t*3.0+uv.x*6.0)+.45*sin(depth*191.0+t*2.0-uv.x*16.);
    vec2 watercoord=uv+vec2((.003+.025*depth)*ripple,
                            .0022*sin(depth*121.0+t*2.0)*smoothstep(0.,.025,depth));
    coord=mix(coord,watercoord,lower);
    vec3 c=scene(coord);
    // Fine moving luminosity accents are subordinate to the changing flow.
    float subtle=.93+.12*fbm(q*20.+cycle*1.6);
    c*=mix(subtle,1.0,lower);
    float flicker=.92+.08*sin(depth*110.-3.0*t+uv.x*3.);
    c=mix(c,c*flicker,lower*.5);
    // No added background glow: retain absolute black of the source.
    c*=smoothstep(.105,.137,r);
    fragColor=vec4(clamp(c,0.,1.),1.);
}
