import sys,zipfile,os
from pathlib import Path
import PIL,pymupdf
site=Path(PIL.__file__).parent.parent
base=Path(sys.base_prefix)
with zipfile.ZipFile('work/runtime.zip','w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
 def files(p,rel,filter=lambda f:True):
  for f in p.rglob('*'):
   if f.is_file() and '__pycache__' not in f.parts and f.suffix not in ['.pyc','.lock','.prefetch'] and filter(f):
    z.write(f,rel+'/'+f.relative_to(p).as_posix())
 for f in ['python.exe','python3.dll','python314.dll','vcruntime140.dll','vcruntime140_1.dll','LICENSE.txt']:
  z.write(base/f,'python/'+f)
 files(base/'DLLs','python/DLLs',lambda f:f.suffix in ('.dll','.pyd') and not f.name.startswith(('_test','_tk','tcl','tk')))
 files(base/'Lib','python/Lib',lambda f:f.suffix=='.py' and f.relative_to(base/'Lib').parts[0] not in ['site-packages','test','idlelib','tkinter','ensurepip','turtledemo','venv'])
 for dir in ['PIL','pymupdf','pillow-12.1.1.dist-info','pymupdf-2.1.dist-info']:
  files(site/dir,'python/Lib/site-packages/'+dir,lambda f:f.name not in ['direct_url.json','RECORD'])
 z.write('work/tectonic.exe','bin/tectonic.exe')
 files(Path('work/texcache'),'texcache')
 print(len(z.namelist()),sum(x.compress_size for x in z.infolist()))
