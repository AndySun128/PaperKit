"""Self-check and installation. Does not enumerate user documents."""
import hashlib, importlib.metadata, os, shutil, subprocess, sys, tempfile, urllib.request, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DATA=Path(os.getenv('PAPERKIT_DATA',ROOT/'data')).resolve()
BIN=ROOT/'.tools'
ENV=ROOT/'.runtime'
URL='https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%400.17.0/tectonic-0.17.0-x86_64-pc-windows-msvc.zip'
SHA='f61ce51f0b0ade1015b7de7ef368541c5424e9756ecbd0d7af97d6d48030845f'

def run(cmd,**kw):
    subprocess.run([str(x) for x in cmd],check=True,**kw)

def modules():
    try:
        import PIL.Image,pymupdf
        for pkg,minimum in [('Pillow',(10,0,0)),('PyMuPDF',(1,24,4))]:
            version=importlib.metadata.version(pkg)
            print(pkg,version)
            if tuple(int(x) for x in version.split('.')[:3])<minimum:return False
        return True
    except (ImportError,OSError,ValueError) as e:
        print('依赖不可用',e)
        return False

def install_modules():
    py=ENV/'Scripts/python.exe'
    if Path(sys.prefix).resolve()!=ENV:
        run([sys.executable,'-m','venv',ENV])
    run([py,'-m','pip','install','--disable-pip-version-check','--only-binary=:all:','--upgrade','--force-reinstall','-r',ROOT/'requirements.txt'])
    run([py,'-B','-X','utf8',__file__,'VerifyInstall'])

def optional():
    import winreg
    browser=next((p for base in ['PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'] for rel in ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'] if (p:=Path(os.getenv(base,'.'))/rel).is_file()),None)
    print('浏览器打印',browser or '可选 · 未找到 Chrome 或 Edge')
    if shutil.which('soffice') or Path('C:/Program Files/LibreOffice/program/soffice.exe').is_file():print('Word 转版 · LibreOffice')
    else:
        try:
            with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT,r'Word.Application\CLSID'):print('Word 转版 · Microsoft Word')
        except OSError:print('可选 · 未找到 Word 或 LibreOffice，仍可提取正文')

def get_engine():
    print('正在下载 Tectonic 0.17.0 并核对 SHA-256…',flush=True)
    BIN.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=BIN) as tmp:
        path=Path(tmp)/'tectonic.zip'
        with urllib.request.urlopen(URL,timeout=100) as resp,path.open('wb') as f:
            shutil.copyfileobj(resp,f)
        if hashlib.sha256(path.read_bytes()).hexdigest()!=SHA:raise ValueError('Tectonic 校验失败，已取消安装')
        with zipfile.ZipFile(path) as z:
            for name in z.namelist():
                part=Path(name).name
                if part.lower()=='tectonic.exe' or part.lower().endswith('.dll'):
                    (Path(tmp)/part).write_bytes(z.read(name))
        exe=Path(tmp)/'tectonic.exe'
        run([exe,'--version'],cwd=tmp)
        for item in Path(tmp).glob('*.dll'):item.replace(BIN/item.name)
        exe.replace(BIN/exe.name)
    return BIN/'tectonic.exe'

def sample_source():
    source=(ROOT/'physics-example.tex').read_text(encoding='utf8')
    return source.replace(r'\end{document}',r"""
\clearpage{\footnotesize 第 1 页}\par
{\large\bfseries 选择题}\par
\begin{adjustbox}{max width=\linewidth,max totalheight=38mm}
$\displaystyle \frac{1}{2}mv^2 + \int_0^R x^2\,dx \quad \mathbf{P}_0 \quad \sqrt{1-\beta^2}\quad\sum_{i=1}^n x_i^2$
\end{adjustbox}
\end{document}""")

def warm(exe,extended=False):
    cache=DATA/'texcache'
    cache.mkdir(parents=True,exist_ok=True)
    print('正在下载中文、数学与 TikZ 排版依赖，首次准备可能需要几分钟…',flush=True)
    with tempfile.TemporaryDirectory(dir=DATA) as tmp:
        from printpress import portable_fonts
        source=portable_fonts(sample_source())
        if extended:source=source.replace(r'\end{document}',r'$\sum_{i=1}^n x_i^2 \in \mathbb{R},\ \oint_L \vec B \cdot d\vec l,\ \varepsilon,\ \mu,\ \pm$ \end{document}')
        (Path(tmp)/'test.tex').write_text(source,encoding='utf8')
        run([exe,'--untrusted','--reruns','1','test.tex'],cwd=tmp,env=dict(os.environ,TECTONIC_CACHE_DIR=str(cache)),timeout=900)

def probe():
    import pymupdf,printpress
    source=sample_source()
    b,engine,log=printpress.compile_pdf(DATA,{'questions':[]},source)
    with pymupdf.open(stream=b,filetype='pdf') as pdf:
        if not len(pdf) or '物理' not in pdf[0].get_text() or not pdf[0].get_pixmap().width:
            raise ValueError('中文 PDF 渲染未通过')
    print('离线编译与渲染通过 · '+engine)

def main(mode):
    os.chdir(ROOT)
    print('Python',sys.version.split()[0],sys.executable,flush=True)
    if not modules():
        if mode=='Install':return install_modules()
        raise ValueError('请运行 install.bat 补齐 Python 依赖。')
    os.environ['PATH']=str(BIN)+os.pathsep+os.environ['PATH']
    if mode=='Start':return run([sys.executable,'-B','-X','utf8',ROOT/'app.py'])
    optional()
    import printpress
    DATA.mkdir(parents=True,exist_ok=True)
    print('数据与宏包缓存目录',DATA,flush=True)
    if mode=='Fonts':
        warm(printpress.tectonic(DATA) or get_engine(),True)
    try:probe()
    except (ValueError,OSError,subprocess.SubprocessError) as err:
        print('离线检测未通过',err,flush=True)
        if mode=='Check':raise ValueError('请运行 install.bat 安装或修复精排环境。')
        exe=printpress.tectonic(DATA)
        if exe:
            try:run([exe,'--version'],timeout=10)
            except (OSError,subprocess.SubprocessError):exe=None
        warm(exe or get_engine())
        probe()
    print('环境已就绪。双击 start.bat 启动卷研。')

if __name__=='__main__':
    try:main(sys.argv[1])
    except Exception as e:
        print('运行失败：',e,'\n请检查网络、目录写入权限和上方提示。已有 Python 依赖时仍可使用浏览器兼容模式。',file=sys.stderr)
        sys.exit(1)
