import * as T from 'three'
import { islands, LIMIT, TAU } from './game.js'

// Keep a marker at each cardinal point and about five units between buoys.
export const BUOYS = 4 * Math.round((TAU * (LIMIT + 1)) / 20)

// Shallow sand bars, refracted light and animation of the surf are evaluated in world space.
export function makeWater() {
  const uniforms = {
    time: { value: 0 },
    menu: { value: 0 },
    bounds: { value: LIMIT },
    shoreCount: { value: 0 },
    shore: { value: islands.map((q) => new T.Vector3(...q)) },
  }
  const water = new T.Mesh(
    new T.PlaneGeometry(280, 280),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
    varying vec2 pos;
    void main(){
      pos=position.xy*vec2(1.,-1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec2 pos;
    uniform float time, bounds, menu;
    uniform int shoreCount;
    uniform vec3 shore[${islands.length}];
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 p=pos;
      float t=time*.52;
      vec2 w=vec2(noise(p*.83-t*.25),noise(p*.75+t*.23))-.5;
      vec2 q=p+w*.82;
      float dep=noise(p*.11+vec2(t*.08,0.))*.6+noise(q*.29-t*.11)*.4;
      float dist=100.;
      for(int i=0;i<${islands.length};i++){
        if(i>=shoreCount)break;
        vec3 isl=shore[i];
        dist=min(dist,length((p-isl.xy)+w*.46)-isl.z);
      }
      float shelf=1.-smoothstep(-1.8,4.6,dist+dep*.7);
      float depth=clamp(.48+dep*.49-.014*p.y+sin(q.x*.25+q.y*.08+t*.22)*.075,0.,1.);
      vec3 col=mix(vec3(.015,.39,.72),vec3(.025,.753,.852),depth);
      col=mix(col,vec3(.18,.888,.827),smoothstep(.38,.82,dep)*.72);
      col=mix(col,vec3(.55,.98,.825),shelf*.94);
      float outer=smoothstep(bounds-.4,bounds+7.,length(q))*(1.-menu);
      col=mix(col,vec3(.013,.32,.611),outer*.84);
      vec2 uv=q*vec2(1.7,2.);
      float net=sin(uv.x+t*.78+.9*sin(uv.y+t))+cos(uv.y-t*.62+sin(uv.x*.71+t));
      float light=1.-smoothstep(.04,.39,abs(net));
      col+=vec3(.6,1.,1.)*(.032+shelf*.052)*light;
      float cloud=noise(p*.066+vec2(.09*t,-.03*t))+noise(p*.12-.07*t)*.28;
      col*=1.-.135*smoothstep(.73,.94,cloud);
      float edge=dist+.18*sin(p.x*3.+t*4.)+.14*cos(p.y*5.-t*2.)+.15*sin(t*3.);
      float foam=(1.-smoothstep(-.1,.22,edge))+.65*(1.-smoothstep(.012,.09,abs(edge-.48)))*smoothstep(.3,.6,dep);
      col=mix(col,vec3(.94,1.,.975),clamp(foam,0.,1.)*.94);
      float spr=noise(p*vec2(1.24,5.6)+w*1.4+vec2(t*.26,-t*.78));
      col=mix(col,vec3(.96,1.,1.),smoothstep(.79,.976,spr)*(.23+.46*dep));
      float belt=1.-smoothstep(.032,.105,abs(length(p)-bounds-.94+.08*sin(atan(p.y,p.x)*${BUOYS}.+t)));
      col=mix(col,vec3(.92,.99,1.),belt*.74*(1.-menu));
      gl_FragColor=vec4(col,1.);
    }`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.y = -0.07
  return water
}
export function radial() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, a] of [
    [0, 1],
    [0.48, 0.89],
    [0.78, 0.48],
    [1, 0],
  ])
    g.addColorStop(p, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
export function makeSpiral() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256)
  g.addColorStop(0, '#1c1c75')
  g.addColorStop(0.48, '#5035c8bf')
  g.addColorStop(1, '#9349d900')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 7; i++) {
    ctx.beginPath()
    for (let l = 0; l <= 200; l++) {
      const f = l / 200,
        u = f * 3.3 + (Math.PI * 2 * i) / 7
      ctx.lineTo(256 + f * 249 * Math.cos(u), 256 + f * 249 * Math.sin(u))
    }
    for (let l = 200; l >= 0; l--) {
      const f = l / 200,
        u = f * 3.3 + (Math.PI * 2 * i) / 7 - 0.31 * Math.sin(Math.PI * f)
      ctx.lineTo(256 + f * 249 * Math.cos(u), 256 + f * 249 * Math.sin(u))
    }
    ctx.fillStyle = i % 2 ? '#9ac7ffc4' : '#fdebffdc'
    ctx.fill()
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  const obj = new T.Mesh(
    new T.PlaneGeometry(12, 12),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  )
  obj.rotation.x = -Math.PI / 2
  return obj
}
