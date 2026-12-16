import printpress
import subjects
import vault
import exam
from attachments import package,cut,raster
from imports import import_file
from drawing import inspect_doc,tikz,postcheck,labeltex
from author import generate,sample
from engine import *
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
import secrets,sys,mimetypes,threading,webbrowser,shutil,tempfile,subprocess
from urllib.parse import quote
from collections import Counter

PORT=int(os.getenv('PAPERKIT_PORT','8765'))
HOST=f'127.0.0.1:{PORT}'
BASE='http://'+HOST
tokenfile=DATA/'agent.token'
if not tokenfile.exists():tokenfile.write_text(secrets.token_urlsafe(32))
TOKEN=tokenfile.read_text()
jobs={}
lock=threading.Lock()
def folder(id):
    if not re.fullmatch('[a-f0-9]{32}',id):raise ValueError('无效编号')
    return DATA/id
def planned(d):
    if not d.get('readonly'):d['exam']=exam.plan(d)
    return d
def get(id):return planned(vault.record(folder(id)))
def store(d):
    if not d.get('readonly'):inspect_doc(d)
    d.pop("exam",None)
    if not d.get('readonly'):d['name']=name(d)
    root=folder(d['id'])
    save(root/('catalog.json' if (root/'catalog.json').exists() else 'paper.json'),d)
    return d
def known_subjects():
    return subjects.candidates(vault.record(p.parent) for p in DATA.glob('*/paper.json'))

def reuse_subject(d,choices):
    current=d['subject']
    d['subject']=subjects.resolve(current,choices) or '未分类'
    if d.get('readonly') and d['subject']!=current:
        d['title']=d['name']=vault.title_source(d)

def library():
    docs=sorted([vault.record(p.parent) for p in DATA.glob('*/paper.json')],key=lambda d:d['created'],reverse=True)
    stats={}
    for d in reversed(docs):
        if d['demo'] or d.get('mode') or not d['archived']:continue
        s=stats.setdefault(d['subject'],dict(points=Counter(),methods=Counter(),types=Counter(),history=[]))
        points=Counter()
        for q in d['questions']:
            for k,f in [('points','point'),('methods','method'),('types','type')]:
                s[k][q.get(f) or '待分类']+=1
            points[q.get('point') or '待分类']+=1
        s['history'].append(dict(date=d['date'],name=d['name'],style=d['style'],points=points))
    return dict(docs=[dict(pages=d.get('pages',0),created=d['created'],archived=d['archived'],examTime=d['examTime'],year=d['year'],readonly=d['readonly'],importName=d.get('importName',''),id=d['id'],name=d['name'],subject=d['subject'],date=d['date'],count=len(d['questions']),demo=d['demo'],mode=d.get('mode','')) for d in docs],stats=stats)
def start(x):
    id=uuid.uuid4().hex
    root=folder(id)
    c=config()
    c['calls']=x.get('calls',{})
    if x.get('modelId'):
        r=next((m for m in c['models'] if m['id']==x['modelId']),None)
        if not r:raise ValueError('所选模型不存在')
        if c['shared']:c['roles']=[r]*3
        pos=2 if x.get('mode') else 0
        c['roles'][pos]=r
    root.mkdir()
    jobs[id]={'state':'running','step':'准备图片'}
    def run():
        def progress(step):jobs[id]['step']=step
        try:
            if not x.get('mode') and not x.get('demo'):
                c['subjects']=known_subjects()
            opts=x.get('opts',{})
            if opts.get('preset')=='skill':
                opts.setdefault('calcLayout','pair')
                opts.setdefault('rules',{t:dict(gap=0,solo=t=='解答题' and opts['calcLayout']=='solo') for t in types})
            else:opts.setdefault('rules',{t:dict(gap=g,solo=False) for t,g in zip(types,[0,10,45,0])})
            if x.get('document'):
                data,count=import_file(c,root,x['document'],opts,progress)
            elif x.get('demo')=='physics':
                count=0;data=sample()
            elif x.get('mode'):
                count=0;data=generate(c,x,opts,progress,get)
            elif x.get('demo'):
                data=demo(root/'1.jpg')
                count=1
            else:
                paths=[]
                for i,raw in enumerate(x['images']):
                    paths.append(root/f'{i+1}.jpg')
                    prepare(paths[-1],raw)
                if not paths:raise ValueError('请选择图片')
                count=len(paths)
                data=pipeline(c,paths,opts,progress)
            if 'subjects' in c and not (x.get('document') or {}).get('subject','').strip():
                reuse_subject(data,c['subjects'])
            now=datetime.datetime.now()
            data.update(id=id,opts=opts,demo=bool(x.get('demo')),date=now.strftime('%Y-%m-%d'),created=now.isoformat(),pages=count)
            data.setdefault('readonly',False)
            data.setdefault('archived',not data.get('demo') and not data.get('mode'))
            data['examTime']=(vault.when(opts.get('period')) if not data.get('readonly') else '') or vault.when(data.get('examTime')) or vault.when(data.get('title',''),data.get('importName',''))
            data['year']=data['examTime'][:4]
            store(data)
            jobs[id]={'state':'done'}
        except Exception as e:
            jobs[id]={'state':'error','error':str(e)}
            shutil.rmtree(root,ignore_errors=True)
    threading.Thread(target=run,daemon=True).start()
    return {'id':id}

def plain(s):return re.sub(r'[\\%&#_$^~{}]',lambda m:{'\\':r'\textbackslash{}','^':r'\textasciicircum{}','~':r'\textasciitilde{}'}.get(m[0],'\\'+m[0]),s)

def tex(d):
    def body(s):
        s=re.sub('[①-⑳]',lambda m:'（'+str(ord(m[0])-ord('①')+1)+'）',s)
        parts=re.split(r'(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)',s)
        return ''.join(printpress.math_text(t) if i%2 else labeltex(t.replace('Ω','Ω'),plain).replace('\n','\\par\n') for i,t in enumerate(parts))
    o=d['opts']
    def graphics(i,q,side=False):
        rows=[]
        for j,f in enumerate(q.get('figures',[]),1):
            if f.get('kind')=='原图':
                width=max(20,min(155,int(f.get('width',85))))
                graphic=r'\includegraphics[width='+str(width)+r'mm,height=165mm,keepaspectratio]{figures/q'+str(i+1)+'-'+str(j)+'.jpg}'
            else:graphic=tikz(f,plain,body)
            g=min(40,max(0,int(f.get('gap',o.get('figureGap',3)))))
            if side and f.get('render',{}).get('w',0)>=85:graphic=graphic.replace(r'\node[inner sep=0pt]',r'\node[inner sep=0pt,scale=1.18]')
            if side:graphic=r'\begin{adjustbox}{max width=\linewidth,max totalheight=38mm}'+graphic+r'\end{adjustbox}'
            rows.extend([r'\par\noindent\begin{minipage}{\linewidth}\centering\vspace*{'+str(g)+'mm}',graphic,r'\par\vspace*{'+str(g)+r'mm}\end{minipage}\par'])
        return rows
    spec=exam.plan(d)
    if spec:return exam.tex(d,spec,plain,body,graphics)
    rows=[r"""\documentclass[UTF8,12pt,a4paper]{ctexart}
\usepackage{amsmath,amssymb,geometry,xcolor,tikz,adjustbox,graphicx}
\geometry{margin=22mm}
\setlength{\parindent}{0pt}
\linespread{1.35}
\begin{document}
\begin{center}\Large\bfseries """+plain(d['name'])+r'\end{center}']
    last=False
    for i,q in enumerate(d['questions']):
        rule=o.get('rules',{}).get(q['type'],{})
        solo=rule.get('solo')
        if i and (solo or last):rows.append(r'\clearpage')
        last=solo
        rows.append(r'\par\medskip\textbf{'+str(i+1)+'.} '+body(q['text'])+r'\par')
        if q.get('source'):rows.append(r'{\small\color{gray}来源：'+plain(q['source'])+r'}\par')
        rows.extend(graphics(i,q))
        if rule.get('gap') and not solo:rows.append(r'\vspace*{'+str(min(200,max(0,int(rule['gap']))))+'mm}')
    answers=solutions(d)
    if answers:
        rows.append(r'\clearpage\section*{参考答案与解析}')
        for i,line in answers:rows.append(r'\par\medskip\textbf{'+str(i)+'.} '+body(line))
    return '\n'.join(rows+[r'\end{document}'])
def solutions(d):
    result=[]
    for i,q in enumerate(d['questions'],1):
        lines=[label+q[k] for k,label in [('answer','答案　'),('analysis','解析　'),('point','知识点　'),('score','建议得分点　')] if d['opts'].get(k) and q.get(k)]
        if lines:result.append((i,'\n'.join(lines)))
    return result

def browser_pdf(d):
    planned(d)
    exe=next((str(p) for base in ['PROGRAMFILES','PROGRAMFILES(X86)','LOCALAPPDATA'] for rel in ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'] if (p:=Path(os.getenv(base,'.'))/rel).exists()),None)
    if not exe:raise ValueError('需要 Chrome 或 Edge')
    with tempfile.TemporaryDirectory(dir=DATA,ignore_cleanup_errors=True) as temp:
        path=Path(temp)
        page=path/'paper.html'
        page.write_text('<!doctype html><meta charset="utf-8"><base href="'+(ROOT/'static').as_uri()+'/"><link rel="stylesheet" href="katex.min.css"><link rel="stylesheet" href="paper.css"><body><main id="sheet"></main><script src="katex.min.js"></script><script src="paper.js"></script><script>renderPaper(document.querySelector("main"),'+dump(d).replace('<',r'\u003c')+')</script>',encoding='utf8')
        out=path/'paper.pdf'
        subprocess.run([exe,'--headless','--disable-gpu','--disable-background-networking','--no-first-run','--no-pdf-header-footer','--user-data-dir='+str(path/'profile'),'--print-to-pdf='+str(out),page.as_uri()],timeout=60,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=0x08000000)
        if not out.exists():raise ValueError('PDF 渲染失败，请检查浏览器')
        if d.get('exam'):
            import pymupdf as fitz
            with fitz.open(str(out)) as document:
                skip=int(bool(d['exam']['cover']))
                total=len(document)-skip
                for i in range(skip,len(document)):
                    pg=document[i]
                    pg.insert_textbox(fitz.Rect(70,pg.rect.height-40,pg.rect.width-70,pg.rect.height-13),f'共 {total} 页',fontname='china-s',fontsize=9,align=1)
                return document.tobytes(garbage=3,deflate=True)
        return out.read_bytes()

def typeset(d):
    if d.get('readonly'):raise ValueError('原件只读')
    planned(inspect_doc(d))
    if d['opts'].get('pdfEngine')=='browser':return browser_pdf(d),'浏览器',''
    return printpress.compile_pdf(DATA,d,tex(d))

def pdf(d):return typeset(d)[0]

def measure(d):
    inspect_doc(d)
    exe=printpress.tectonic(DATA)
    if not exe:raise ValueError('未找到 Tectonic，请安装后加入 PATH。常规图表检查仍可使用。')
    targets=[]
    right={t["i"] for g in (exam.plan(d) or {}).get("groups",[]) for t in g["items"] if t["side"]}
    code=[r'\documentclass[UTF8,12pt,a4paper]{ctexart}\usepackage{tikz,amsmath,amssymb}\begin{document}']
    for i,q in enumerate(d['questions'],1):
        for j,f in enumerate(q.get('figures',[]),1):
            a=f['render']
            if 'rows' in a or a.get('photo'):continue
            targets.append((i,j,a))
            code.append(tikz(f,plain,plain))
            code.append(r'\par\begingroup\small')
            for k,p in a['shapes']:
                if k=='label':
                    code.append(r'\setbox0=\hbox{'+labeltex(p[2],plain)+r'}\typeout{PKLABEL:\the\wd0,\the\ht0,\the\dp0}')
            code.append(r'\endgroup')
    if not targets:return dict(count=0,notes=['未找到矢量图。表格使用行列和宽度检查。'])
    code.append(r'\end{document}')
    with tempfile.TemporaryDirectory(dir=DATA) as tmp:
        root=Path(tmp)
        (root/'audit.tex').write_text('\n'.join(code),encoding='utf8')
        env=os.environ.copy()
        if (DATA/'texcache').is_dir():env['TECTONIC_CACHE_DIR']=str(DATA/'texcache')
        proc=subprocess.run([str(exe),'--untrusted','--only-cached','--keep-logs','--reruns','0','audit.tex'],cwd=tmp,env=env,timeout=60,capture_output=True,creationflags=0x08000000)
        if proc.returncode:raise ValueError('TikZ 编译未通过。请检查图形或 Tectonic 的 ctex、tikz 本地缓存。')
        log=(root/'audit.log').read_text(encoding='utf8',errors='replace')
        mm=25.4/72.27
        metrics=[(float(w)*mm,(float(h)+float(b))*mm) for w,h,b in re.findall(r'PKLABEL:([\d.]+)pt,([\d.]+)pt,([\d.]+)pt',log)]
        notes=[]
        if 'Missing character:' in log:notes.append('字体缺字，请核对图中文字')
        for i,j,a in targets:
            n=sum(k=='label' for k,p in a['shapes'])
            if len(metrics)<n:raise ValueError('未读取到完整字体尺寸')
            notes.extend(f'第{i}题图{j} · '+msg for msg in postcheck(a,[(w*1.18,h*1.18) for w,h in metrics[:n]] if i-1 in right and a.get("w",0)>=85 else metrics[:n]))
            metrics=metrics[n:]
        return dict(count=len(targets),notes=notes)

class Handler(BaseHTTPRequestHandler):
    def send(self,content,mime='application/json',code=200,filename=None):
        if not isinstance(content,bytes):content=dump(content).encode()
        self.send_response(code)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(content)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-src blob:; frame-ancestors 'none'")
        if filename:self.send_header('Content-Disposition',"attachment; filename*=UTF-8''"+quote(filename))
        self.end_headers()
        self.wfile.write(content)
    def handle_request(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin',BASE)!=BASE:return self.send({},code=403)
        path=self.path.split('?')[0]
        post=self.command=='POST'
        if not post and not path.startswith('/api/'):
            f='index.html' if path=='/' else path[1:]
            if not re.fullmatch(r'[\w./-]+',f) or '..' in f:return self.send({},code=404)
            p=(ROOT/'static'/f).resolve()
            if not p.is_relative_to(ROOT/'static') or not p.is_file():return self.send({},code=404)
            return self.send(p.read_bytes(),mimetypes.guess_type(p)[0] or 'application/octet-stream')
        agent=secrets.compare_digest(self.headers.get('Authorization',''),'Bearer '+TOKEN)
        ui=self.headers.get('X-PaperKit')=='1' and self.headers.get('Sec-Fetch-Site')=='same-origin'
        if not ui and not agent:return self.send({},code=403)
        if post:
            size=int(self.headers.get('Content-Length',0))
            if size>240*1024**2:raise ValueError('请求过大，请分批上传')
            x=json.loads(self.rfile.read(size))
            if path=='/api/settings' and ui:return self.send(configure(x))
            if path=='/api/check' and ui:
                i=int(x['role'])
                with tempfile.TemporaryDirectory(dir=DATA) as tmp:
                    test=Path(tmp)/'sample.jpg'
                    if i==0:
                        im=Image.new('RGB',(360,160),'white')
                        ImageDraw.Draw(im).text((75,35),'7392',font=ImageFont.truetype('msyh.ttc',62),fill='black')
                        im.save(test)
                    result=ask(dict(config(),calls=x.get('calls',{})),i,'只输出一个JSON对象，唯一字段value为'+('图中的数字。' if i==0 else '数字7392。'),[test] if i==0 else [])
                    if str(result.get('value'))!='7392':raise ValueError('接口有响应，但未正确返回测试值。')
                return self.send({'ok':True})
            if path=='/api/measure' and ui:return self.send(measure(x))
            if path=='/api/preflight':return self.send(planned(inspect_doc(x)))
            if path=='/api/solve':
                d=get(x['id'])
                if d.get('readonly'):raise ValueError('原件只读')
                notes=[]
                solve(dict(config(),calls=x.get('calls',{})),d['questions'],d['opts'],lambda s:None,notes)
                return self.send(dict(questions=d['questions'],warnings=notes))
            if path=='/api/crop':
                if 'data' in x:
                    raw=base64.b64decode(x['data'].split(',')[-1],validate=True)
                    with Image.open(io.BytesIO(raw)) as im:
                        if im.width*im.height>40000000:raise ValueError('图片超过 4000 万像素')
                        return self.send(raster(im))
                root=folder(x['id'])
                return self.send(cut(root/f"{int(x['page'])}.jpg",x['box']))
            if path=='/api/jobs':return self.send(start(x))
            if path in ('/api/read','/api/metadata'):
                root=folder(x['id'])
                d=vault.record(root)
                before=dump(d)
                if path=='/api/read':
                    c=dict(config(),strictRead=True,calls=x.get('calls',{})) if x.get('ai') else None
                    choices=known_subjects()
                    if c is not None:c['subjects']=choices
                    vault.analyze(root,d,x,c)
                    reuse_subject(d,choices)
                    if not d.get('readonly'):
                        inspect_doc(d)
                        d['name']=name(d)
                elif set(x)=={'id','archived'}:
                    d['archived']=bool(x['archived'])
                else:
                    moment=x.get('examTime','').strip()
                    if moment and vault.when(moment)!=moment:raise ValueError('考试时间应为 YYYY、YYYY-MM 或 YYYY-MM-DD，请核对日期')
                    d.update(subject=x.get('subject','').strip() or '未分类',examTime=moment,year=moment[:4],archived=bool(x['archived']))
                    if d['readonly']:d['title']=d['name']=vault.title_source(d)
                    else:d['name']=name(d)
                with lock:
                    if dump(vault.record(root))!=before:raise ValueError('试卷已变更，请刷新重试')
                    save(root/'catalog.json',d)
                return self.send(d)
            if path=='/api/save':
                with lock:
                    d=get(x['id'])
                    if d.get('readonly'):raise ValueError('原件只读')
                    if 'opts' in x and x['opts'].get('period')!=d['opts'].get('period'):
                        d['examTime']=vault.when(x['opts'].get('period'))
                        d['year']=d['examTime'][:4]
                    for k in ['title','subject','questions','marks','opts','style']:
                        if k in x:d[k]=x[k]
                    if not d['subject'].strip() or not d['questions']:raise ValueError('科目和题目不可为空')
                    return self.send(planned(store(d)))
            if path=='/api/delete' and ui:
                get(x['id'])
                shutil.rmtree(folder(x['id']))
                return self.send({})
        else:
            if path=='/api/settings':return self.send(public(config()))
            if path=='/api/library':return self.send(library())
            if path=='/api/token' and ui:return self.send({'token':TOKEN})
            parts=path.split('/')
            if len(parts)>=4:
                route,id=parts[2:4]
                if route=='jobs':return self.send(jobs.get(id,{'state':'done'} if (folder(id)/'paper.json').exists() else {'state':'error','error':'任务不存在或已中断'}))
                d=get(id)
                if route=='papers':return self.send(d)
                if route=='original':
                    return self.send(vault.original(folder(id),d).read_bytes(),'application/octet-stream',filename=d['importName'])
                if d.get('readonly'):
                    src=folder(id)/'source.pdf'
                    if route=='image' and src.exists():return self.send(vault.page_image(folder(id),int(parts[4])),'image/png')
                    if route=='pdf' and src.exists():return self.send(src.read_bytes(),'application/pdf',filename=d['name']+'.pdf')
                    if route=='tex' and d['importName'].lower().endswith(('.tex','.latex','.ltx')):return self.send(vault.original(folder(id),d).read_bytes(),'application/x-tex',filename=d['importName'])
                    if route!='image':raise ValueError('原件只读，请下载原文件')
                if route=='image':return self.send((folder(id)/f'{int(parts[4])}.jpg').read_bytes(),'image/jpeg')
                if route=='proof' and ui:
                    return self.send(printpress.proof(*typeset(d),d))
                if route=='bundle':return self.send(package(d,tex(d)),'application/zip',filename=d['name']+'.zip')
                if route=='tex':return self.send(tex(d).encode(),'application/x-tex',filename=d['name']+'.tex')
                if route=='pdf':return self.send(pdf(d),'application/pdf',filename=d['name']+'.pdf')
        self.send({},code=404)
    def do_GET(self):
        try:self.handle_request()
        except (BrokenPipeError,ConnectionResetError):pass
        except Exception as e:self.send({'error':str(e)},code=400)
    do_POST=do_GET

if __name__=='__main__':
    try:server=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
    except OSError:
        if '--quiet' in sys.argv:raise
        webbrowser.open(BASE)
        sys.exit()
    if '--quiet' not in sys.argv:webbrowser.open(BASE)
    print('PaperKit  '+BASE+'  |  Ctrl+C to stop',flush=True)
    server.serve_forever()


