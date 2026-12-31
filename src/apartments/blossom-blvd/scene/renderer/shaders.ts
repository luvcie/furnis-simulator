const printLighting = `
  uniform sampler2D glow;
  uniform float evening;
  vec3 printLight(vec3 color){
    vec3 c=max(vec3(.0),color*mix(1.038,.992,evening));
    float black=min(c.r,min(c.g,c.b));
    c-=.034*(1.-exp(-black*14.5));
    float peak=max(c.r,max(c.g,c.b));
    float knee=.669;
    float excess=max(.0,peak-knee);
    float mapped=min(peak,knee)+(1.-knee)*excess/(1.-knee+excess);
    float bleach=1.-1./(1.+.195*(peak-mapped));
    c*=mapped/max(.00001,peak);
    return mix(c,vec3(mapped),bleach);
  }
  vec3 develop(vec3 original,vec3 c,vec2 uv,vec2 size){
    vec2 u=vec2(1.14,0.)/size,v=vec2(0.,1.14)/size;
    vec3 local=.25*(texture2D(rgb,uv+u).rgb+texture2D(rgb,uv-u).rgb+
                    texture2D(rgb,uv+v).rgb+texture2D(rgb,uv-v).rgb);
    // Restore the small contrast of the weave without outlining a window
    // frame or the boundary of a white wall.
    vec3 delta=original-local;
    float edge=max(max(abs(delta.r),abs(delta.g)),abs(delta.b));
    float amount=.285*(1.-smoothstep(.022,.159,edge));
    c=max(vec3(0.),c+amount*delta);
    c*=mix(vec3(1.011,1.013,1.022),vec3(1.006,1.017,1.049),evening);
    vec3 scatter=texture2D(glow,uv).rgb;
    c+=mix(.054,.072,evening)*scatter*(.19+.81*sqrt(min(c,vec3(1.))));
    return c;
  }
`;

const visitorOverlay = `
 uniform sampler2D visitorDepth;
 uniform vec4 visitorUV;
 uniform float behindWalls;
 vec3 showVisitor(vec3 base,vec2 uv,vec2 px,float seen){
   if(behindWalls<.5)return base;
   vec2 tile=uv*visitorUV.xy+visitorUV.zw;
   if(any(lessThan(tile,vec2(.001)))||any(greaterThan(tile,vec2(.999))))return base;
   vec2 stepUV=px*visitorUV.xy*.95;
   float cover=0.,inner=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     float d=texture2D(visitorDepth,tile+stepUV*vec2(float(i),float(j))).r;
     float visible=(1.-step(.996,d))*smoothstep(.0012,.0034,d-seen);
     cover=max(cover,visible);
     inner+=visible/9.;
   }
   vec3 edge=mix(base,vec3(.997,.981,.923),cover*.85);
   return mix(edge,mix(base,vec3(.012,.127,.095),.655),smoothstep(.18,.73,inner));
 }
`;

export const fullscreenVertex = "varying vec2 st;void main(){st=uv;gl_Position=vec4(position,1.);}";

export const glowExtractFragment = `varying vec2 st;
    uniform sampler2D image;uniform vec2 samplePx;
    void main(){
      vec2 d=samplePx*vec2(1.,-1.);
      vec3 c=.25*(texture2D(image,st+samplePx).rgb+texture2D(image,st-samplePx).rgb+
                   texture2D(image,st+d).rgb+texture2D(image,st-d).rgb);
      float luminance=dot(c,vec3(.2126,.7152,.0722));
      float excess=smoothstep(.63,1.28,luminance)*min(1.,3./max(luminance,.001));
      gl_FragColor=vec4(c*excess,1.);
    }`;

export const glowBlurFragment = `varying vec2 st;
    uniform sampler2D image;uniform vec2 stride;
    vec3 pair(float n){
      return texture2D(image,st+stride*n).rgb+texture2D(image,st-stride*n).rgb;
    }
    void main(){
      vec3 c=texture2D(image,st).rgb*.117;
      c+=pair(1.47)*.211+pair(3.43)*.14+pair(5.38)*.066+pair(7.34)*.0245;
      gl_FragColor=vec4(c,1.);
    }`;

export const ambientOcclusionFragment = `varying vec2 st;uniform mat4 inv;uniform sampler2D depth;uniform vec2 resolution;uniform float persp;uniform float interior,sampleShift;
  vec3 pos(vec2 uv){
    float d=texture2D(depth,uv).x;
    vec4 p=inv*vec4(2.*vec3(uv,d)-1.,1.);
    return p.xyz/p.w;
  }
  void main(){
    vec2 stepPx=1./resolution;
    vec3 p=pos(st);
    if(-p.z>38.){gl_FragColor=vec4(1.);return;}
    vec3 dx=pos(st+vec2(stepPx.x,0))-p;
    vec3 dx2=p-pos(st-vec2(stepPx.x,0));
    vec3 dy=pos(st+vec2(0,stepPx.y))-p;
    vec3 dy2=p-pos(st-vec2(0,stepPx.y));
    vec3 n=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
    float spin=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838)))+sampleShift);
    vec2 ray=vec2(cos(spin),sin(spin));
    float occlusion=0.;
    float proj=.5*resolution.y/(inv[1][1]*mix(1.,max(-p.z,.08),persp));
    for(int i=0;i<18;i++){
      ray=mat2(-.7374,-.6755,.6755,-.7374)*ray;
      float f=(float(i)+.52)/18.;
      float r=1.6+min(proj*.55,155.)*f*f;
      vec2 s=clamp(st+ray*r*stepPx,.001,.999);
      vec3 h=pos(s)-p;
      float d=length(h);
      float a=max(0.,dot(n,h)/max(.0003,d)-.084);
      occlusion+=a*max(0.,1.-d/.68)/(1.+d*4.);
    }
    float q=clamp(1.-occlusion*mix(.288,.169,interior),.25,1.);
    gl_FragColor=vec4(q,q,q,1.);
  }`;

export const colorCompositeFragment = visitorOverlay + `varying vec2 st;uniform vec2 resolution;uniform sampler2D rgb;uniform sampler2D ao;uniform sampler2D depth;uniform mat4 inv;uniform float interior;
   ${printLighting}
   float z(vec2 uv){float d=texture2D(depth,uv).x*2.-1.;return (d*inv[2][2]+inv[3][2])/(d*inv[2][3]+inv[3][3]);}
   void main(){
    float center=z(st);
    vec2 px=1.35/resolution;
    float tot=2.,q=2.*texture2D(ao,st).r;
    vec2 p1=st+vec2(px.x,0.);float w1=1./(.5+65.*abs(z(p1)-center));tot+=w1;q+=w1*texture2D(ao,p1).r;
    vec2 p2=st-vec2(px.x,0.);float w2=1./(.5+65.*abs(z(p2)-center));tot+=w2;q+=w2*texture2D(ao,p2).r;
    vec2 p3=st+vec2(0.,px.y);float w3=1./(.5+65.*abs(z(p3)-center));tot+=w3;q+=w3*texture2D(ao,p3).r;
    vec2 p4=st-vec2(0.,px.y);float w4=1./(.5+65.*abs(z(p4)-center));tot+=w4;q+=w4*texture2D(ao,p4).r;
    vec3 original=texture2D(rgb,st).rgb;
    float vignette=1.-mix(.112,.091,interior)*dot(st-.5,st-.5);
    vec3 col=original*(vignette*mix(q/tot,1.,mix(.06,.137,interior)));
    col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,mix(1.045,1.016,interior));
    if(interior>.5)col=develop(original,col,st,resolution);
    if(behindWalls>.5)col=showVisitor(col,st,1./resolution,texture2D(depth,st).x);
    gl_FragColor=vec4(col,1.);
    if(interior>.5){
      gl_FragColor.rgb=printLight(col);
    }else{
      #include <tonemapping_fragment>
    }
    #include <colorspace_fragment>
   }`;

export const combineSamplesFragment = `varying vec2 st;uniform sampler2D total;
     void main(){
       gl_FragColor=vec4(texture2D(total,st).rgb*.25,1.);
       #include <colorspace_fragment>
     }`;
