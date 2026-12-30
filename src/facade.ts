import * as THREE from 'three'
/** 0 by day, 1 when lamps are on. */
export const dusk = { value: 0 }
const NOISE = 'float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y); }'
/** Laid courses: bricks, mud bricks, cut blocks, slates or large panels. Drawn by the shader, so there is nothing to download. */
export function courses(w: number, h: number, o: { joint: number; tone: number; vary: number; bond?: number; rough?: number; wear?: number; lap?: number; metal?: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? .9, metalness: o.metal ?? 0, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { cA: { value: new THREE.Vector4(w, h, o.joint, o.tone) }, cB: { value: new THREE.Vector4(o.vary, o.bond ?? .5, o.wear ?? .2, o.lap ?? 0) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vWN;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP,vWN; uniform vec4 cA,cB; ${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
      vec3 cn=abs(normalize(vWN)); vec2 cu=cn.y>.86?vWP.xz:vec2(cn.x>cn.z?vWP.z:vWP.x,vWP.y); vec2 cq=cu/cA.xy; cq.x+=floor(cq.y)*cB.y; vec2 ci=floor(cq),cf=fract(cq);
      float fw=max(fwidth(cu.x),fwidth(cu.y)), far=smoothstep(cA.y*.28,cA.y*.9,fw);
      vec2 ce=min(cf,1.-cf)*cA.xy; float jt=1.-smoothstep(cA.z*.5,cA.z*.5+max(fw,.006),min(ce.x,ce.y));
      float cv=h1(ci)-.5, st=vn(cu*.35)*.6+vn(cu*1.7)*.4-.5;
      diffuseColor.rgb*=mix(1.+cv*cB.x,1.,far)*(1.+st*cB.z*1.6)*mix(1.,mix(1.12,.72,cf.y),cB.w*(1.-far));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*cA.w,jt*(1.-far)); diffuseColor.rgb*=mix(1.,mix(1.,cA.w,cA.z*2./cA.y),far*.5);`)
  }
  return m
}
/** A pane of glass with a room behind it. The room is worked out per pixel, so a thousand windows cost two triangles each. */
export function rooms() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .07, metalness: .4 })
  m.onBeforeCompile = s => {
    s.uniforms.dusk = dusk
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 room; attribute vec2 seed; varying vec4 vR; flat varying vec2 vS; varying vec3 vWP,vWN;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal; vR=room; vS=seed;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vR; flat varying vec2 vS; varying vec3 vWP,vWN; uniform float dusk; ${NOISE}
      vec3 inside(vec2 p,vec2 sz,float sd,float kind,vec3 d){
        float big=step(2.2,sz.y), mx=max(0.,(3.4-sz.x)*.5), sill=mix(.85,.05,big), D=3.4+h1(vec2(sd,1.))*2.5; vec2 lo=vec2(-mx,-sill), hi=vec2(sz.x+mx,sz.y+.45);
        float a=h1(vec2(sd,2.)), b=h1(vec2(sd,3.)), c=h1(vec2(sd,4.)), e=h1(vec2(sd,5.)), on=step(kind>1.5?.25:.45,h1(vec2(sd,6.)));
        vec3 wall=mix(mix(vec3(.78,.7,.58),vec3(.55,.62,.6),step(.4,a)),vec3(.7,.52,.42),step(.75,a)); if(kind>1.5) wall=vec3(.78,.8,.82); if(kind<.5) wall=vec3(.42,.33,.25);
        vec3 t=vec3((d.x>0.?hi.x-p.x:lo.x-p.x)/d.x,(d.y>0.?hi.y-p.y:lo.y-p.y)/d.y,D/d.z); float k=min(t.x,min(t.y,t.z)); vec3 q=vec3(p,0.)+d*k; vec3 o; float lamp=0.;
        if(k==t.z){ o=wall; vec2 u=(q.xy-lo)/(hi-lo); float pic=step(abs(u.x-.3-b*.3),.12)*step(abs(u.y-.62),.13); o=mix(o,vec3(a,b*.7+.2,c)*.55,pic*step(.35,c)); float shelf=step(abs(u.x-.82),.14)*step(u.y,.75); o=mix(o,mix(vec3(.24,.15,.1),vec3(h1(floor(vec2(u.x*46.,u.y*6.))+sd),h1(floor(vec2(u.x*46.,u.y*6.))+sd+3.),.35)*.6,step(.18,fract(u.y*6.))*step(fract(u.y*6.),.8)),shelf*step(c,.6)); }
        else if(k==t.y){ if(d.y>0.){ o=vec3(.86); vec2 g=fract(q.xz*vec2(.5,.55))-.5; lamp=kind>1.5?step(abs(g.x),.32)*step(abs(g.y),.1):0.; } else o=vec3(.34,.22,.14)*(.85+.3*h1(vec2(floor(q.x*6.),sd))); }
        else o=wall*.74;
        float f=D*(.34+.2*b), kf=f/d.z; if(kf<k){ vec2 s2=p+d.xy*kf-vec2(sz.x*.5+(e-.5)*1.2,lo.y); float top=step(abs(s2.x),.8)*step(abs(s2.y-.74),.04)+step(abs(abs(s2.x)-.72),.04)*step(s2.y,.74); float sofa=step(abs(s2.x),.95)*step(s2.y,.42)+step(abs(s2.x),.8)*step(s2.y,.8); float scr=step(abs(s2.x-.1),.3)*step(abs(s2.y-1.02),.19);
          float man=step(length((s2-vec2(-.35,1.28))*vec2(1.,.85)),.13)+step(abs(s2.x+.35),.22)*step(s2.y,1.12)*step(.5,s2.y); if(kind>1.5){ if(top>0.) { o=vec3(.5,.42,.36); k=kf; } if(scr>0.){ o=vec3(.35,.6,.85)*1.3; lamp=.35; k=kf; } } else if((a>.5?sofa:top)>0.){ o=a>.5?vec3(.25+b*.3,.24,.3+c*.2):vec3(.3,.18,.11); k=kf; } if(man>0.&&e>.55){ o=s2.y>1.14?vec3(.42,.27,.2):vec3(b,.3,c)*.5; k=kf; } }
        float z=d.z*k; float day=mix(.5,.12,clamp(z/D,0.,1.)); vec3 warm=kind>1.5?vec3(1.,.98,.92):vec3(1.,.74,.42); vec3 L=o*day*(1.-dusk*.93)+o*warm*on*mix(.1,1.05,dusk)*(1.-.35*z/D)+lamp*on*warm*mix(.5,1.6,dusk);
        // curtains and blinds
        if(kind<1.5&&kind>.5){ float w2=.1+.24*c, u=p.x/sz.x, cu=step(.3,b)*(step(u,w2)+step(1.-w2,u)); vec3 cl=mix(vec3(.8,.76,.68),vec3(.55+a*.3,.3,.28),step(.7,c))*(.72+.28*sin(p.x*58.)); L=mix(L,cl*(.42*(1.-dusk*.9)+warm*on*dusk*.5),min(1.,cu)); }
        if(kind>1.5){ float bl=step(1.-.5*step(.62,b)*c,p.y/sz.y); L=mix(L,vec3(.7)*(.7+.3*step(.3,fract(p.y*11.)))*(.45*(1.-dusk*.9)+on*dusk*.6),bl); }
        return L; }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.diffuseContribution*=.04; material.diffuseColor*=.04;')
      .replace('#include <emissivemap_fragment>', `vec3 rN=normalize(vWN), rT=normalize(cross(vec3(0.,1.,0.),rN)), rd=normalize(vWP-cameraPosition), ld=vec3(dot(rd,rT),rd.y,max(.03,-dot(rd,rN))); ld+=vec3(equal(ld,vec3(0.)))*1e-4;
      totalEmissiveRadiance+=inside(vR.xy,vR.zw,vS.x,vS.y,ld)*mix(vec3(1.),vColor.rgb,.35);`)
  }
  return m
}
