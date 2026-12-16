from pathlib import Path
import zipfile,subprocess,sys
from PIL import Image,ImageDraw
Path('work').mkdir(exist_ok=True)
Path('outputs').mkdir(exist_ok=True)
im=Image.new("RGBA",(256,256))
dr=ImageDraw.Draw(im)
dr.rounded_rectangle((4,4,252,252),58,fill='#087e6b')
dr.rounded_rectangle((60,43,193,212),17,fill='white')
for y,w in [(82,76),(113,56),(144,72),(175,39)]:dr.rounded_rectangle((87,y,87+w,y+9),4,fill='#087e6b')
im.save('work/kit.ico',sizes=[(i,i) for i in (16,24,32,48,64,128,256)])
def compile_args(args,**kw):
 subprocess.run([a.replace('installer/','installer\\').replace('work/','work\\').replace('outputs/','outputs\\') for a in args],**kw)
cc=[r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/codepage:65001','/target:winexe','/platform:x64','/optimize+','/win32icon:work/kit.ico','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:Microsoft.CSharp.dll']
compile_args(cc+['/out:work/PaperKit.exe','installer/Common.cs','installer/Launcher.cs'],check=True)
root=Path('.')
with zipfile.ZipFile('work/program.zip','w',zipfile.ZIP_DEFLATED) as z:
 z.write('work/PaperKit.exe','PaperKit.exe')
 for p in map(Path,subprocess.check_output(['git','ls-files','-z']).decode('utf8').strip('\0').split('\0')):
  if p.parts[0] in ('.git','work','outputs','installer','.github'):continue
  if p.is_file() and not set(p.parts)&{'data','.tools','.runtime','__pycache__'} and p.suffix not in ('.bat',) and p.name!='setup.ps1':z.write(p,'program/'+p.relative_to(root).as_posix())
compile_args(cc+['/out:outputs/PaperKit-Setup.exe','/resource:work/program.zip,program.zip','/resource:work/runtime.zip,runtime.zip','installer/Common.cs','installer/Setup.cs'],check=True)
print(Path('outputs/PaperKit-Setup.exe').stat().st_size)
