"""Compile app-generated sources only. Imported originals never enter this pipeline."""
import base64, os, re, shutil, subprocess, tempfile
from pathlib import Path
from attachments import photo_names,validate

def tectonic(data):
    exe=shutil.which('tectonic') or os.getenv('CODEX_TECTONIC_PATH')
    if exe:return exe
    marker=data/'tectonic-path.txt'
    base=Path(os.getenv('ProgramFiles','C:/Program Files'))/'WindowsApps'
    if marker.exists():
        p=Path(marker.read_text(encoding='utf8').strip()).resolve()
        if p.name=='tectonic.exe' and p.is_relative_to(base) and p.is_file():return str(p)
    try:return next(base.glob('OpenAI.CodexPrimaryRuntime.*/dependencies/native/tectonic/tectonic.exe'),None)
    except OSError:return None

def compile_pdf(data,d,source):
    exe=tectonic(data)
    xe=shutil.which('xelatex')
    if not (xe or exe):raise ValueError('未找到排版引擎。请安装含 ctex 的 XeLaTeX 或已缓存中文宏包的 Tectonic。也可选择浏览器打印。')
    env=os.environ.copy()
    env.update(openin_any='p',openout_any='p',shell_escape='f')
    if (data/'texcache').is_dir():env['TECTONIC_CACHE_DIR']=str(data/'texcache')
    with tempfile.TemporaryDirectory(dir=data,ignore_cleanup_errors=True) as tmp:
        root=Path(tmp)

        for name,f in photo_names(d):
            (root/name).parent.mkdir(exist_ok=True)
            (root/name).write_bytes(validate(f))
        engines=[]
        if exe:engines.append(('Tectonic',[str(exe),'--only-cached','--untrusted','--keep-logs','--reruns','1','main.tex'],1))
        if xe:engines.append(('XeLaTeX',[xe,'-no-shell-escape','-interaction=nonstopmode','-halt-on-error','main.tex'],2))
        failures=[]
        for engine,args,n in engines:
            code=portable_fonts(source) if engine=='Tectonic' else source
            (root/'main.tex').write_text(code,encoding='utf8')
            for filename in ('main.pdf','main.log','main.aux'):
                (root/filename).unlink(missing_ok=True)
            for _ in range(n):
                proc=subprocess.run(args,cwd=root,env=env,timeout=120,capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                if proc.returncode:break
            log=(root/'main.log').read_text(encoding='utf8',errors='replace') if (root/'main.log').exists() else ''
            if not proc.returncode and (root/'main.pdf').exists():
                return (root/'main.pdf').read_bytes(),engine,log
            msg=(proc.stdout+proc.stderr).decode('utf8','replace')
            reason=next((l for l in (log+'\n'+msg).splitlines() if l.startswith(('!','error:'))),'请检查公式和本机 ctex、TikZ 宏包缓存。')
            if 'xdvipdfmx' in reason or 'Font ' in reason:
                reason=next((l for l in msg.splitlines() if 'Could not locate' in l),reason)+'。请运行 fonts.bat 补全字体'
            failures.append(engine+' · '+reason[:180])
        raise ValueError('编译失败。'+' / '.join(failures))

def proof(pdf,engine,log,d):
    import pymupdf as fitz
    warnings=list(d.get('checks',[]))
    labels={item['i']:g['label']+'第 '+str(item['num'])+' 题' for g in (d.get('exam') or {}).get('groups',[]) for item in g['items']}
    for i,q in enumerate(d.get('questions',[]),1):
        for key in ['text','analysis','answer','score']:
            if key!='text' and not d['opts'].get(key):continue
            if re.search(r'\$[^$\n]*[?？][^$\n]*\$',str(q.get(key,''))):
                warnings.append(labels.get(i-1,f'第 {i} 题')+f'（编辑列表第 {i} 题）的公式含问号，请确认是否有未完成的推导。')
    if d.get('marks'):warnings.append('还有 '+str(len(d['marks']))+' 处原图标记待核对。')
    for m in re.finditer(r'Overfull \\([hv])box \(([\d.]+)pt[^\n]*',log):
        if float(m[2])>1:warnings.append(('横向' if m[1]=='h' else '纵向')+'溢出 '+m[2]+' pt，请检查长公式或图表。')
    if 'Missing character:' in log:warnings.append('有字体缺字，请核对符号。')
    if 'undefined references' in log:warnings.append('存在未解析的交叉引用。')
    pages=[]
    with fitz.open(stream=pdf,filetype='pdf') as book:
        skip=int(bool((d.get('exam') or {}).get('cover')))
        for i,p in enumerate(book):
            text=p.get_text()
            blocks=p.get_text('blocks')
            if not text.strip() and not p.get_image_info() and not p.get_drawings():warnings.append(f'第 {i+1} 页疑似空白。')
            if any(b[0]<25 or b[2]>p.rect.width-25 for b in blocks):warnings.append(f'第 {i+1} 页内容接近纸张边缘。')
            if d.get('exam') and i>=skip and '共'+str(len(book)-skip)+'页' not in re.sub(r'\s+','',text):
                warnings.append(f'第 {i+1} 页未识别到正确总页数。')
            dpi=max(54,min(120,int(120*(30/len(book))**.5)))
            pix=p.get_pixmap(dpi=dpi,colorspace=fitz.csRGB,alpha=False)
            pages.append(base64.b64encode(pix.tobytes('jpeg',jpg_quality=86)).decode())
    return dict(engine=engine,pages=pages,warnings=list(dict.fromkeys(warnings)),pdf=base64.b64encode(pdf).decode())

# Only inert mathematical notation is accepted inside model-supplied math.
MATH=set("""frac dfrac tfrac cfrac sqrt binom dbinom tbinom displaystyle textstyle scriptstyle scriptscriptstyle
left right middle big Big bigg Bigg bigl bigr Bigl Bigr biggl biggr Biggl Biggr
sum prod coprod int iint iiint oint limits nolimits lim limsup liminf sup inf max min log ln lg exp sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh det dim gcd mod bmod pmod arg ker Pr
alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega
pm mp times div cdot cdots ldots vdots ddots dots circ bullet star ast degree partial nabla infty hbar ell angle perp parallel triangle square Box sim simeq equiv approx cong propto le leq ge geq neq ne ll gg leqslant geqslant to mapsto gets longrightarrow longleftarrow rightarrow leftarrow leftrightarrow Rightarrow Leftarrow Leftrightarrow implies iff uparrow downarrow 
in notin not ni subset subseteq supset supseteq cup cap bigcup bigcap setminus emptyset varnothing forall exists nexists neg land lor wedge vee opuses oplus otimes bigoplus therefore because quad qquad colon mid vert Vert lvert rvert lVert rVert lbrace rbrace langle rangle lceil rceil lfloor rfloor backslash prime dagger
mathrm mathbf mathit mathsf mathtt mathbb mathcal mathfrak mathrm boldsymbol bm text textrm textnormal textbf operatorname overline underline overbrace underbrace vec hat bar tilde dot ddot widehat widetilde overrightarrow overleftarrow overset underset stackrel boxed phantom vphantom hphantom substack choose displaylines begin end""".split())
def math_text(t):
    from drawing import SYMBOLS
    inner=t[2:-2] if t.startswith('$$') else t[1:-1]
    inner=re.sub(r'\\rm\s+([a-zA-Z0-9]+)',r'\\mathrm{\1}',inner)
    inner=re.sub(r'\\(?:文本|rm\s*)?([\u4e00-\u9fff]+)',r'\\text{\1}',inner)
    if '^^' in inner or re.search(r'(?<!\\)[%#$]',inner):raise ValueError('公式含特殊字符，请检查百分号或美元符号的转义。')
    for cmd in re.findall(r'\\([a-zA-Z]+|.)',inner):
        if cmd not in MATH and cmd not in ' ,;:!|{}%#$&_\\>':raise ValueError('请检查公式，暂不支持命令 \\'+cmd)
    rest=re.sub(r'\\(?:begin|end)\{(?:[pbvBV]?matrix|cases|aligned|gathered|array|smallmatrix|split)\}','',inner)
    if re.search(r'\\(?:begin|end)\b',rest):raise ValueError('公式包含非数学环境。')
    inner=''.join('\\'+SYMBOLS[ch]+' ' if ch in SYMBOLS else ch for ch in inner).replace('−','-').replace('°',r'^{\circ}').replace(r'\degree',r'^{\circ}').replace(r'\bm{',r'\boldsymbol{')
    return (r'\['+inner+r'\]') if t.startswith('$$') else '$'+inner+'$'

def portable_fonts(source):
    # Reuse scalable outlines for small math sizes missing in minimal offline bundles.
    source=re.sub(r'\\mathbf\s*(\{[A-Za-z0-9]+\}|[A-Za-z])',r'\\pkBold{\1}',source)
    return source.replace(r'\begin{document}',r"""\begin{document}
\DeclareFontShape{OML}{cmm}{m}{it}{<->cmmi12}{}
\DeclareFontShape{OMS}{cmsy}{m}{n}{<->cmsy10}{}
\DeclareFontShape{OT1}{cmr}{m}{n}{<->cmr12}{}
\newcommand{\pkBold}[1]{\mbox{\bfseries #1}}
""",1)
