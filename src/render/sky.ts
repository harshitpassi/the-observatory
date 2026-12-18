import chapter from "../../data/curated/chapter.json";
import pins from "../../data/curated/maps.json";
import * as T from "three";
import { observer, rad, J, S, moon } from "../astro";
export const shader = `
uniform mat3 rotation;
uniform sampler2D jMap,eMap;
uniform bool hasJ,hasE;
uniform vec2 size;
uniform vec3 forward,rightward,upward,j,e,sun,zenith;
uniform float lens,land,compare;
float hash(vec2 p){return fract(sin(dot(p,vec2(17.1,113.5)))*4375.5453);}
float noise(vec2 p){
 vec2 f=fract(p),i=floor(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){return noise(p)*.5+noise(p*2.13)*.26+noise(p*4.35)*.14+noise(p*8.9)*.07+noise(p*18.1)*.03;}
vec3 body(vec3 ray,vec3 center,float radius,bool ice,inout float depth,vec3 bg){
 vec3 c=center/radius;
 float along=dot(ray,c);
 vec3 off=ray*along-c;
 float h=1.-dot(off,off);
 if(h<=0.||along<0.)return bg;
 float z=sqrt(h);
 if((along-z)*radius>depth)return bg;
 depth=(along-z)*radius;
 vec3 n=normalize(off-ray*z);
 vec2 p=vec2(atan(n.y,n.x),asin(n.z));
 vec3 base;
 if((ice&&!hasE)||(!ice&&!hasJ)){
 float w=fb(p*vec2(8.,24.));
 float v=p.y+.023*(w-.5)+.003*sin(p.x*9.);
 float bands=.5+.28*sin(31.*v+.7*sin(11.*v))+.12*sin(78.*v)+.08*sin(181.*v+2.*w);
 base=mix(vec3(.46,.245,.14),vec3(1.,.92,.79),smoothstep(.05,.92,bands))*(.7+.53*w);
 if(ice)base=vec3(.83,.78,.67)*(.69+.48*fb(p*15.));
 }else{
 vec3 local=ice?n:rotation*n;
 float lat=atan(local.z*(ice?1.:1.15043),length(local.xy));
 vec2 uv=vec2(atan(local.y,local.x)/6.28318530718,lat/3.14159265+.5);
 vec3 sampleColor=ice?texture2D(eMap,uv).rgb:texture2D(jMap,uv).rgb;
 bool gap=max(max(sampleColor.r,sampleColor.g),sampleColor.b)<.016||(ice&&lat< -1.44862);
 base=gap?mix(vec3(.12,.13,.16),vec3(.28,.29,.31),step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)/8.))):sampleColor;
 }
 float light=max(0.,dot(n,normalize(sun-center)));
 return base*(.045+.98*pow(light,.48))*(.68+.32*pow(z,.4));
}
void main(){
 vec2 uv=(2.*gl_FragCoord.xy-size)/size.x;
 vec3 ray=normalize(forward+lens*(uv.x*rightward+uv.y*upward));
 float depth=1.e10;
 vec3 col=body(ray,j,71492.,false,depth,vec3(.009,.012,.017));
 if(land<.5)col=body(ray,e,1561.,true,depth,col);
 else{
 float y=dot(ray,zenith);
 vec2 bearing=vec2(dot(ray,vec3(-zenith.y,zenith.x,0.)),ray.z);
 float ridge=.025*(fb(bearing*17.+vec2(45.,27.))-.52)+.005*(noise(bearing*221.)-.5);
 if(y<ridge){
 // Intersect a horizontal ice plane in the local east/north basis.
 vec2 p=bearing*1.7/max(.004,-y);
 float relief=fb(p*.42+vec2(17.,93.));
 float r=fb(p*vec2(1.3,.53)+relief*2.);
 vec2 q=mat2(.82,.57,-.57,.82)*p;
 float vein=abs(sin(q.x*.93+q.y*.15+2.8*relief+.24*r));
 float fissure=smoothstep(.005,.095,vein);
 float slope=clamp(.42+1.8*(r-.5)+.25*(relief-.5),.08,1.);
 vec3 ice=mix(vec3(.052,.075,.091),vec3(.38,.49,.58),slope)*(.38+.62*fissure);
 float mountain=clamp((ridge-y)*60.,0.,1.);
 vec3 distant=mix(vec3(.07,.10,.13),vec3(.25,.32,.37),fb(bearing*130.+y*100.))*mix(.6,1.,mountain);
 col=mix(distant,ice,smoothstep(.018,.095,-y))*(.58+.42*clamp(dot(normalize(sun),zenith),0.,1.));
 }
 if(compare>0.){
 vec3 m=normalize(j);
 vec3 side=normalize(cross(m,zenith));
 vec3 ref=m*cos(.161)+side*sin(.161);
 float d=length(ray-ref);
 if(abs(d-compare)<lens*1.65/size.x&&y>ridge)col=vec3(1.,.81,.52);
 }
 }
 gl_FragColor=vec4(col,1.);
}`;
export function create(
  canvas: HTMLCanvasElement,
  loaded: (target: string) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  const scene = new T.Scene(),
    cam = new T.Camera();
  const uniforms: Record<string, T.IUniform> = {};
  for (const key of "size forward rightward upward j e sun zenith lens land compare".split(
    " ",
  ))
    uniforms[key] = { value: null };
  const textures: T.Texture[] = [];
  let disposed = false;
  Object.assign(uniforms, {
    rotation: {
      value: new T.Matrix3()
        .fromArray(chapter.europaToJupiter.flat())
        .transpose(),
    },
    jMap: { value: null },
    eMap: { value: null },
    hasJ: { value: false },
    hasE: { value: false },
  });
  fetch("/cache/maps.json")
    .then((r) => r.json())
    .then((rows: any[]) => {
      for (const m of pins) {
        const row = rows.find((x) => x.sha256 === m.sha256);
        if (!row) continue;
        const key = m.target === "Jupiter" ? "j" : "e";
        const level = row.levels.at(-1);
        if (!/^[a-f0-9]{64}$/.test(level.sha256)) continue;
        new T.TextureLoader().load(
          "/cache/" + level.sha256 + ".png",
          (texture) => {
            if (disposed) {
              texture.dispose();
              return;
            }
            texture.wrapS = T.RepeatWrapping;
            texture.anisotropy = Math.min(
              4,
              renderer.capabilities.getMaxAnisotropy(),
            );
            texture.needsUpdate = true;
            textures.push(texture);
            uniforms[key + "Map"].value = texture;
            uniforms["has" + key.toUpperCase()].value = true;
            loaded(m.target);
          },
        );
      }
    })
    .catch(() => {});
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: shader,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    dispose() {
      disposed = true;
      textures.forEach((x) => x.dispose());
      mesh.geometry.dispose();
      mat.dispose();
      renderer.dispose();
    },
    draw(
      t: number,
      lon: number,
      fov: number,
      yaw: number,
      pitch: number,
      dist: number,
      show: boolean,
    ) {
      const w = innerWidth,
        h = innerHeight,
        d = Math.min(devicePixelRatio, 1.5);
      if (
        canvas.width !== Math.floor(w * d) ||
        canvas.height !== Math.floor(h * d)
      )
        renderer.setSize(w * d, h * d, false);
      const values = sceneValues(
        t,
        lon,
        fov,
        yaw,
        pitch,
        dist,
        show,
        canvas.width,
        canvas.height,
      );
      for (const [k, v] of Object.entries(values)) uniforms[k].value = v;
      renderer.render(scene, cam);
    },
  };
}

export function sceneValues(
  t: number,
  lon: number,
  fov: number,
  yaw: number,
  pitch: number,
  dist: number,
  show: boolean,
  width: number,
  height: number,
) {
  const site = observer(lon),
    land = t >= 42;
  let j = site.j,
    sun = site.sun,
    e = new T.Vector3(),
    zenith = site.up;
  const north = new T.Vector3(0, 0, 1);
  let forward = new T.Vector3();
  if (land) {
    forward.set(-zenith.y, zenith.x, 0).applyAxisAngle(zenith, yaw * rad);
  } else {
    zenith = north;
    const direction = new T.Vector3(0.94, 0.341, 0)
      .normalize()
      .applyAxisAngle(north, yaw * rad);
    direction.applyAxisAngle(
      direction.clone().cross(north).normalize(),
      pitch * rad,
    );
    j = direction.multiplyScalar(dist);
    e = j.clone().sub(J);
    sun = S.clone().sub(J).add(j);
    forward = j.clone().normalize();
  }
  const rightward = forward.clone().cross(zenith).normalize();
  if (land) forward.applyAxisAngle(rightward, (9 + pitch) * rad);
  const upward = rightward.clone().cross(forward).normalize();
  const values = {
    size: new T.Vector2(width, height),
    forward,
    rightward,
    upward,
    j,
    e,
    sun,
    zenith,
    lens: Math.tan((fov * rad) / 2),
    land: +land,
    compare: show ? 2 * Math.sin((moon * rad) / 4) : 0,
  };
  return values;
}

// Perspective divide using the same camera basis as the fragment shader.
export function europaLabel(
  yaw: number,
  pitch: number,
  dist: number,
  fov: number,
  width: number,
  height: number,
) {
  const s = sceneValues(35, 0, fov, yaw, pitch, dist, false, width, height);
  const depth = s.forward.dot(s.e);
  if (depth <= 0) return null;
  const x = (s.rightward.dot(s.e) * width) / (2 * depth * s.lens);
  const y = (-s.upward.dot(s.e) * width) / (2 * depth * s.lens);
  const nearJupiter = s.j.length() - 71492;
  const ray = s.e.clone().normalize();
  const along = ray.dot(s.j);
  if (
    depth > nearJupiter &&
    along > 0 &&
    along < depth &&
    s.j.clone().addScaledVector(ray, -along).length() < 71492
  )
    return null;
  if (Math.abs(x) > width / 2 - 60 || Math.abs(y) > height * 0.32) return null;
  return { left: width / 2 + x, top: height / 2 + y };
}
