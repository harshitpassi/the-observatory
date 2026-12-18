"""Build the local HST/MUSE field from reviewed FITS products."""
import io
import hashlib
import json
from pathlib import Path
import subprocess
import tarfile
import numpy as np
from astropy.io import fits
from astropy.wcs import WCS
from PIL import Image

base = Path('.originals/hudf')
cache = Path('public/cache')
base.mkdir(parents=True, exist_ok=True)
cache.mkdir(parents=True, exist_ok=True)
ledger = json.loads(Path('tools/field/sources.json').read_text())

def sha(b):
    return hashlib.sha256(b).hexdigest()

for item in ledger:
    path = base / item['url'].split('/')[-1]
    source = path if path.exists() else path.with_suffix('.part')
    if source != path:
        subprocess.run(['curl','-fsSL','--retry','3','--max-time','600',item['url'],'-o',str(source)],check=True)
    if sha(source.read_bytes()) != item['sha256']:
        raise ValueError('Release changed or incomplete: '+str(source))
    if source != path:
        source.replace(path)

def table(archive,name):
    # Only read named members, never extract a tarball to disk.
    return fits.open(io.BytesIO(archive.extractfile(name).read()))

with tarfile.open(base/'UDF_HUDF_Catalogs_FULL.tar.gz') as t:
    main = table(t,'dr2_main_09.fits')[1].data
    lines = table(t,'dr2_lines_09.fits')[1].data
    revised = table(t,'dr1_dr2_09.fits')[1].data
with tarfile.open(base/'tutorial_source.tar.gz') as t:
    example = table(t,'DR2_MXDF_001037.fits')
assert example[0].header['ID']==1037 and example[0].header['REFSPEC']=='ORI_MXDF_505'
spec = example['SPE_ORI_MXDF_505_DATA']
variance = example['SPE_ORI_MXDF_505_STAT'].data
assert spec.header['CTYPE1']=='AWAV' and spec.header['CRPIX1']==1 and len(spec.data)==3721
def num(v):
    return float(v) if np.isfinite(v) and abs(v)<1e15 else None

def publish(data,suffix):
    key = sha(data)
    file = cache/(key+suffix)
    temp = file.with_suffix('.tmp')
    temp.write_bytes(data)
    temp.replace(file)
    return key

def encode(image,kind):
    buf=io.BytesIO()
    Image.fromarray(image).save(buf,format=kind,quality=95,subsampling=0)
    return publish(buf.getvalue(),'.'+('jpg' if kind=='JPEG' else 'png'))

# The 60 mas mosaics share a native pixel grid. Preserve north up, east left.
size=5250
rgb=np.zeros((size,size,3),dtype=np.uint8)
for c,(band,gain) in enumerate([('775w',1.4),('606w',1),('435w',1.75)]):
    h=fits.open(base/f'hlsp_xdf_hst_acswfc-60mas_hudf_f{band}_v1_sci.fits')[0]
    assert h.shape==(size,size) and h.header['BUNIT']=='ELECTRONS/S'
    w=WCS(h.header)
    x,y=w.all_world2pix(main['RA'],main['DEC'],0)
    if c==0:
        x0,y0=x,y
    assert np.max(np.hypot(x-x0,y-y0))<1e-5
    for j in range(0,size,256):
        v=h.data[::-1][j:j+256]
        rgb[j:j+256,:,c]=np.clip(np.arcsinh(np.nan_to_num(v)*gain*125)*58+5,0,255)
assert np.all((x>=0)&(x<size)&(y>=0)&(y<size))
ra,dec=w.all_pix2world(x,y,0)
residual=float(np.max(np.hypot(ra-main['RA'],dec-main['DEC']))*3600)
assert residual < 1e-5
image=encode(rgb,'JPEG')
del rgb

# Reproject the released mosaic exposure map with nearest-neighbour sampling.
exp=fits.open(base/'EXPMAP-IMAGE_UDF-MOSAIC.fits')['DATA']
ew=WCS(exp.header)
mask=np.zeros((size,size),dtype=np.uint8)
for j in range(0,size,128):
    xx,yy=np.meshgrid(np.arange(size),size-1-np.arange(j,min(size,j+128)))
    a,b=ew.all_world2pix(*w.all_pix2world(xx,yy,0),0)
    a,b=np.rint(a).astype(int),np.rint(b).astype(int)
    ok=(a>=0)&(b>=0)&(a<exp.shape[1])&(b<exp.shape[0])
    mask[j:j+128][ok]=np.where(np.nan_to_num(exp.data[b[ok],a[ok]])>0,255,0)
footprint=encode(mask,'PNG')

by_id={}
for v in lines[lines['SNR']>=3]:
    if not all(num(v[k]) is not None for k in ['SNR','LBDA_OBS','FLUX','FLUX_ERR','LBDA_REST']):
        continue
    by_id.setdefault(int(v['ID']),[]).append([str(v['LINE']),str(v['LINESET']),float(v['LBDA_OBS']),float(v['LBDA_REST']),float(v['FLUX']),float(v['FLUX_ERR']),float(v['SNR'])])
history={}
for v in revised:
    history.setdefault(int(v['DR2_ID']),[]).append([int(v['DR1_ID']),float(v['DR1_Z']),int(v['DR1_ZCONF']),str(v['DR2_COM'])])
rows=[]
for i,v in enumerate(main):
    k=int(v['ID'])
    rows.append(dict(id=k,ra=float(v['RA']),dec=float(v['DEC']),x=float(x[i]+.5),y=float(size-y[i]-.5),
        z=num(v['Z']),err=num(v['Z_ERR']),sys=num(v['ZSYS']),conf=int(v['ZCONF']),depth=num(v['DEPTH']),
        field=str(v['DATASET']),hst=str(v['IN_HST']),ref=str(v['REFZ']),old=history.get(k,[]),
        lines=sorted(by_id.get(k,[]),key=lambda line:-line[-1])))
assert len(rows)==len(set(v['id'] for v in rows))==2221
spectrum=dict(start=spec.header['CRVAL1'],step=spec.header['CDELT1'],flux=list(map(num,spec.data)),variance=list(map(num,variance)))
data=json.dumps(dict(size=size,image=image,footprint=footprint,rows=rows,spectrum=spectrum),allow_nan=False,separators=(',',':')).encode()
report=dict(catalog=publish(data,'.json'),image=image,footprint=footprint,sources=len(rows),revised=sum(bool(r['old']) for r in rows),lines=sum(len(r['lines']) for r in rows),samples=len(spec.data),maxRoundtripArcsec=residual,selection='All DR2 main records. Show finite fitted lines at S/N ≥ 3. Revisions by DR2_ID. Reference spectrum only for 1037.',display='HST XDF 60 mas F775W/F606W/F435W as RGB with gains 1.4/1/1.75 and asinh stretch. MUSE mosaic positive exposure mask, nearest pixel.')
Path('reports/hudf.json').write_text(json.dumps(report,indent=2)+'\n')
print(report)
