"""Daily UTC anchors for the fixed TDB interval. Valid only without leap steps."""
import hashlib,json,pathlib
import spiceypy as spice
p=pathlib.Path('public/cache/naif0012.tls')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='678e32bdb5a744117a467cd9601cd6b373f0e9bc9bbde1371d5eee39600a039b'
spice.furnsh(str(p))
start=spice.str2et('2023 DEC 19 00:00 TDB')
anchors=[spice.et2utc(start+i*86400,'ISOC',3)+'Z' for i in range(31)]
assert all(abs(spice.deltet(start+i*86400,'ET')-spice.deltet(start,'ET'))<0.01 for i in range(31))
pathlib.Path('data/curated/month-utc.json').write_text(json.dumps(anchors,indent=2)+'\n')
