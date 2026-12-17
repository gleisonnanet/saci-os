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
    // A slow continuous orbit, one revolution per video cycle. The void
    // remains anchored; different plasma layers gently shear and breathe.
    float ring=exp(-pow((r-radius)/.081,2.));
    float plume=smoothstep(.125,.19,r)*(1.-smoothstep(.44,.60,r));
    float orbit=a-t;
    float eddy=.028*sin(3.0*orbit+2.0*t+14.0*r)
              +.021*sin(7.0*orbit-3.0*t-11.0*r);
    // Local, periodic bubbles swell and collapse along the moving edge.
    // Keep amplitude deliberately small: no exaggerated ring deformation.
    float bubbles=pow(.5+.5*sin(9.0*orbit+3.0*t),3.0)
                 -pow(.5+.5*sin(13.0*orbit-2.0*t+.8),3.0);
    float rr=r+.0037*ring*bubbles
              +.0030*plume*sin(5.0*orbit-2.0*t+22.0*r);
    vec2 q=vec2(cos(orbit+eddy*plume),sin(orbit+eddy*plume))*rr;
    vec2 turbulence=vec2(fbm(q*19.0+cycle*.85),fbm(q*19.0-cycle*.9+11.3))-.5;
    vec2 small=vec2(fbm(q*43.0+cycle*1.1+3.6),fbm(q*43.0-cycle*1.1+21.1))-.5;
    q+=(turbulence*.035+small*.013)*plume;
    vec2 coord=center+q/vec2(ratio,1.);
    // Transition smoothly from volumetric material above to liquid reflection
    // below the waterline. The latter has traveling, non-rigid ripples.
    float water=1.-.655;
    float lower=1.-smoothstep(water-.025,water+.025,uv.y);
    float depth=max(water-uv.y,0.);
    float ripple=sin(depth*115.0-t*3.0+uv.x*6.0)+.45*sin(depth*191.0+t*2.0-uv.x*16.);
    vec2 watercoord=uv+vec2((.003+.025*depth)*ripple,
                            .0022*sin(depth*121.0+t*2.0)*smoothstep(0.,.025,depth));
    // Sample the plasma and water independently. Never rotate the horizontal
    // reflection into the sky, and blend colors rather than warping across
    // the waterline (which would distort the horizon into a bright seam).
    vec3 plasmaColor=scene(coord)*smoothstep(water-.016,water+.035,coord.y);
    plasmaColor*=1.-smoothstep(.91,1.0,uv.y);
    vec3 waterColor=scene(watercoord);
    vec3 c=mix(plasmaColor,waterColor,lower);
    // Fine moving luminosity accents are subordinate to the changing flow.
    float subtle=.96+.075*fbm(q*20.+cycle*1.3)+.025*ring*bubbles;
    c*=mix(subtle,1.0,lower);
    float flicker=.95+.05*sin(depth*110.-3.0*t+uv.x*3.);
    c=mix(c,c*flicker,lower*.5);
    // No added background glow: retain absolute black of the source.
    c*=smoothstep(.105,.137,r);
    fragColor=vec4(clamp(c,0.,1.),1.);
}
