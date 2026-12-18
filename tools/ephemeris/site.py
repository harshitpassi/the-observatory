import spiceypy as s, numpy as np, json, hashlib, urllib.request, pathlib
for name,digest in [('pck/pck00011.tpc','3dff7b1dbeceaa01f25467767d3fa25816051c85d162d1edf04acb310ee28bb1'),('pck/gm_de440.tpc','924ddf4fb9ead9fe8a1aa55780bcabde40b09d00065d58226e24b68d8092f140'),('lsk/naif0012.tls','678e32bdb5a744117a467cd9601cd6b373f0e9bc9bbde1371d5eee39600a039b')]:
 p=pathlib.Path('public/cache')/name.split('/')[1]
 if not p.exists(): urllib.request.urlretrieve('https://naif.jpl.nasa.gov/pub/naif/generic_kernels/'+name,p)
 assert hashlib.sha256(p.read_bytes()).hexdigest()==digest
 s.furnsh(str(p))
a=json.load(open('data/curated/states.json'))
i=716
et=s.str2et('2023 DEC 29 00:00:00 TDB')+i*600
r=s.pxform('J2000','IAU_EUROPA',et)
def pos(k): return r@a[str(k)]['rows'][i][:3]
j=pos(599)-pos(502)
sun=pos(10)-pos(502)
out=dict(index=i,et=et,utc=s.et2utc(et,'ISOC',3)+'Z',longitude=-76,latitude=0,eye=1.7,j=j.tolist(),sun=sun.tolist(),moonDistance=np.linalg.norm(pos(301)-pos(399)),bodies={k:dict(name=s.bodc2n(int(k)),radii=s.bodvrd(k,'RADII',3)[1].tolist(),gm=s.bodvrd(k,'GM',1)[1][0]) for k in a})
out["europaToJupiter"]=s.pxform("IAU_EUROPA","IAU_JUPITER",et).tolist()
print(out)
json.dump(out,open('data/curated/chapter.json','w'),indent=2)
