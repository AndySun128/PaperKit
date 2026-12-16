"""Print presets shared by browser, PDF and editable LaTeX."""
import re
from decimal import Decimal

NAMES=('选择题','填空题','解答题','其他')
PRESETS=('physics','probability','circuit','skill')

def plan(d):
    o=d.get('opts',{})
    style=o.get('preset')
    if style not in PRESETS:return None
    course=str(o.get('course') or d['subject']).strip()
    other=style=='circuit'
    qs=d['questions']
    groups=[];count=0
    fields=[('answer','答案'),('analysis','解析'),('point','知识点'),('score','建议得分点')]
    on=any(q.get(k) and o.get(k) for q in qs for k,_ in fields)
    title=str(o.get('examTitle') or d.get('title') or d['name'])
    marks=[]
    for idx,kind in enumerate(NAMES):
        ids=[i for i,q in enumerate(qs) if (q['type'] if q['type'] in NAMES else '其他')==kind]
        if not ids:continue
        label=kind
        if idx==2 and style!='probability':label='计算题'
        if idx==0 and style not in ('physics','skill'):label='单项选择题'
        if idx==3:label='其他题型'
        n=len(ids)
        heading='一二三四'[len(groups)]+'、'+label
        pts=str(o.get('marks',{}).get(kind,'')).strip()
        score=''
        if re.fullmatch(r'\d{1,4}(?:\.\d{1,2})?',pts) and Decimal(pts)>0:
            total=Decimal(pts)*n
            score=format(total,'f')
            heading+=f'（每小题 {pts} 分，共 {score} 分）'
        else:heading+=f'（共 {n} 小题）'
        marks.append(score)
        rule=o.get('rules',{}).get(kind,{})
        group=dict(heading=heading,label=label,count=n,items=[],keys=[],choice=idx==0,solo=rule.get('solo',idx==2),gap=max(0,min(200,int(rule.get('gap',0) or 0))))
        group['pair']=idx==2 and not group['solo'] and o.get('calcLayout')=='pair'
        for ordinal,i in enumerate(ids,1):
            count+=1
            num=count if o.get('continuous',other) else ordinal
            q=qs[i]
            answer=str(q.get('answer') or '').strip() if o.get('answer') else ''
            key=re.fullmatch(r'[\s（(]*([A-Ha-h][A-Ha-h、,， ]{0,7})[.。)）\s]*',answer)
            if not key and idx==0:key=re.match(r'^(?:答案[：:]?|选)?\s*([A-H])(?=[。．.、：:\s])',answer)
            value=key[1].upper() if key else ''
            group['keys'].append([str(num),value or '—'])
            lines=[(name,str(q[k])) for k,name in fields if o.get(k) and q.get(k)]
            if idx==0 and value and len(lines)==1 and len(answer)<=3:lines=[]
            figs=q.get('figures') or []
            side=(o.get('side',True) and len(figs)==1 and figs[0].get('kind') not in ('原图','表格') and '$$' not in q['text'] and len(q['text'])<280)
            group['items'].append(dict(i=i,num=num,lines=lines,side=side,
                progress=f'{label} {ordinal} / {n}' if group['solo'] or group['pair'] else ''))
        group['keyTable']=idx==0 and any(k[1]!='—' for k in group['keys'])
        if group['keyTable']:
            for entry,cell in zip(group['items'],group['keys']):
                if cell[1]=='—' and not entry['lines']:cell[1]='待核'
        groups.append(group)
    detail=[]
    if marks and all(marks):detail.append('满分 '+format(sum(Decimal(s) for s in marks),'f')+' 分')
    for k in ('duration','examMode'):
        if o.get(k):detail.append(str(o[k]).strip())
    label='试题 · 参考答案与解析' if on else '试题'
    scoreRows=[['题号']+['一二三四'[i] for i in range(len(groups))]+['总分'],
               ['分数']+marks+([str(sum(Decimal(s) for s in marks))] if marks and all(marks) else ['']),
               ['得分']+['']*(len(groups)+1)]
    note=str(o.get('examNote','')).strip()
    if not note:
        parts=[g['label'] for g in groups if g['solo']]
        note=('、'.join(parts)+'每页一题，留白处可直接作答。' if parts else '请按题号依次作答。')+('参考答案与解析附在试题之后。' if on else '')
    return dict(groups=groups,course=course,title=title,cover=o.get('cover',style in ('physics','probability')),
                detail='　　　'.join(detail),school=o.get('school',''),period=o.get('period',''),
                endNote=str(o.get('endNote','')).strip(),note=note,tag=label,header=course+(' · 试题与解析' if on else ' · 试题'),
                answers=on,scoreRows=scoreRows if o.get('scoreTable',other) else [],blank=o.get('blankTable',other))

def keyrows(g,blank=False):
    for j in range(0,g['count'],10):
        cells=g['keys'][j:j+10]
        yield [['题号']+[x[0] for x in cells],['答案']+['' if blank else x[1] for x in cells]]

def question_text(q,body):
    text=q['text']
    def content(value):
        chunks=re.split(r'(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)',value)
        return ''.join(body(v) if i%2 else re.sub(r'(?:\\_){3,}',lambda m:r'\underline{\hspace{'+str(min(88,max(16,round(len(m[0])*2.65))))+'mm}}',body(v)) for i,v in enumerate(chunks))
    if q['type']=='解答题':
        text=re.sub(r'(?<!\n)[ \t]*(?=[（(][1-9][）)])','\n',text).strip()
    if q['type']=='选择题' and '$$' not in text:
        parts=re.split(r'(?<![a-zA-Z\\])([A-D])[.．、](?!\d)\s*',text)
        if parts[1::2]==list('ABCD') and all(v.strip() for v in parts[2::2]):
            return content(parts[0].strip())+r'\par\pkOptions'+''.join('{'+content(v.strip())+'}' for v in parts[2::2])
    return content(text)

def tex(d,p,plain,body,graphics):
    def table(data):
        n=len(data[0])
        lines=[r'\par\smallskip\centerline{\begin{adjustbox}{max width=.96\linewidth}\small\renewcommand{\arraystretch}{1.20}\begin{tabular}{|'+'c|'*n+r'}\hline']
        for row in data:lines.append(' & '.join(plain(x) for x in row)+r'\\\hline')
        return '\n'.join(lines+[r'\end{tabular}\end{adjustbox}}\par\medskip'])
    def heading(t):
        return r'\par\medskip{\bfseries\large '+plain(t)+r'}\par\nobreak\medskip'
    rows=[r"""\documentclass[UTF8,12pt,a4paper]{ctexart}
\usepackage{amsmath,amssymb,geometry,xcolor,tikz,adjustbox,graphicx}
\geometry{left=22mm,right=22mm,top=23mm,bottom=18mm,headheight=16pt,headsep=8pt,footskip=22pt}
\setlength{\parindent}{0pt}
\linespread{1.13}
\raggedbottom
\setlength{\emergencystretch}{2em}
\newbox\pkBlock
\newcommand{\pkStart}{\par\setbox\pkBlock=\vbox\bgroup\hsize=\linewidth}
\newcommand{\pkFinish}{\par\egroup
  \ifdim\dimexpr\ht\pkBlock+\dp\pkBlock\relax>.92\textheight
    \unvbox\pkBlock
  \else\penalty0\box\pkBlock\fi\vskip 2pt minus 2pt}
\newlength{\pkWidth}\newlength{\pkLongest}
\newcommand{\pkMeasure}[1]{\settowidth{\pkWidth}{#1}\ifdim\pkWidth>\pkLongest\setlength{\pkLongest}{\pkWidth}\fi}
\newcommand{\pkCell}[3]{\begin{minipage}[t]{#1\linewidth}\raggedright #2.~#3\end{minipage}}
\newcommand{\pkOptions}[4]{\par\nobreak\smallskip\begingroup
  \setlength{\pkLongest}{0pt}\pkMeasure{A.~#1}\pkMeasure{B.~#2}\pkMeasure{C.~#3}\pkMeasure{D.~#4}%
  \ifdim\pkLongest<.225\linewidth
    \pkCell{.24}{A}{#1}\hfill\pkCell{.24}{B}{#2}\hfill\pkCell{.24}{C}{#3}\hfill\pkCell{.24}{D}{#4}%
  \else\ifdim\pkLongest<.46\linewidth
    \pkCell{.48}{A}{#1}\hfill\pkCell{.48}{B}{#2}\par\smallskip
    \pkCell{.48}{C}{#3}\hfill\pkCell{.48}{D}{#4}%
  \else A.~#1\par B.~#2\par C.~#3\par D.~#4\fi\fi\par\endgroup}
\newcommand{\pkPart}[1]{}
\makeatletter
\def\ps@paperkit{%
\def\@oddhead{\vbox{\hbox to\textwidth{\small """+plain(p['header'])+r"""\hfil 第 \thepage\ 页}\vskip2pt\hrule height.4pt}}%
\let\@evenhead\@oddhead
\def\@oddfoot{\hfil\footnotesize 共 \ifcsname r@pkLast\endcsname\pageref{pkLast}\else 0\fi 页\hfil}%
\let\@evenfoot\@oddfoot}
\makeatother
\begin{document}"""]
    if p['cover']:
        rows.extend([r'\thispagestyle{empty}\vspace*{16mm}\begin{center}',
                     r'{\LARGE\bfseries '+plain(p['course'])+r'\par '+plain(p['period'] or '期末试题')+r'\par}',
                     r'\vspace{5mm}{\Large '+plain(p['tag'])+r'\par}\vspace{14mm}',
                     r'\rule{.72\linewidth}{.55pt}\par\vspace{7mm}',
                     r'{\large '+plain(p['title'])+r'\par}\vspace{4mm}',
                     plain(p['detail'])+r'\par\vspace{9mm}\rule{.72\linewidth}{.55pt}\par\vspace{9mm}',
                     r'\begin{minipage}{.8\linewidth}\small 说明：'+plain(p['note'])+r'\end{minipage}\end{center}\vfill',
                     r'\centerline{\small '+plain('试题与解析' if p['answers'] else '试题')+r'}\clearpage'])
    rows.extend([r'\pagestyle{paperkit}\setcounter{page}{1}\begin{center}'])
    if p['school']:rows.append(r'{\Large\bfseries '+plain(p['school'])+r'\par}')
    rows.append(r'{\Large\bfseries '+plain(p['title'])+r'\par}')
    if p['period']:rows.append(r'\medskip{\large\bfseries '+plain(p['period'])+r'\par}')
    if p['detail']:rows.append(r'\smallskip '+plain(p['detail'])+r'\par')
    rows.append(r'\end{center}\smallskip\hrule\medskip')
    if p['scoreRows']:rows.append(table(p['scoreRows']))
    last=False
    serial=0
    for g in p['groups']:
        for j,t in enumerate(g['items']):
            if (last or g['solo'] or g['pair']) and (j or g is not p['groups'][0]):
                if g['pair'] and j%2:rows.append(r'\vfill')
                else:rows.append(r'\clearpage')
            rows.append(r'\pkStart')
            if j==0:
                rows.append(heading(g['heading']))
                if p['blank'] and g['choice']:
                    for grid in keyrows(g,True):rows.append(table(grid))
            if t['progress']:rows.append(r'\hfill{\small\color{gray}'+plain(t['progress'])+r'}\par\nobreak\medskip')
            i=t['i'];q=d['questions'][i]
            line=r'\textbf{'+str(t['num'])+'.} '+question_text(q,body)+r'\par'
            if q.get('source'):line+=r'{\small\color{gray}来源：'+plain(q['source'])+r'}\par'
            figures=graphics(i,q,side=t['side'])
            serial+=1
            t['serial']=serial
            rows.append('% PaperKit-Question '+g['label'])
            if t['side']:
                rows.extend([r'\noindent\begin{minipage}[t]{.63\linewidth}\vspace{0pt}',line,
                        r'\end{minipage}\hfill\begin{minipage}[t]{.33\linewidth}\vspace{0pt}',*figures,r'\end{minipage}\par'])
            else:rows.extend([line,*figures])
            rows.append('% PaperKit-End')
            rows.append(r'\par\medskip')
            if g['gap'] and not g['solo'] and not g['pair']:rows.append(r'\vspace*{'+str(g['gap'])+'mm}')
            rows.append(r'\pkFinish')
            if g['solo'] or (g['pair'] and j%2):rows.append(r'\vfill')
            last=g['solo'] or g['pair']
    if p['answers']:
        rows.append(r'\clearpage\section*{参考答案与解析}')
        for g in p['groups']:
            if not g['keyTable'] and not any(v['lines'] for v in g['items']):continue
            if g['keyTable']:
                rows.append(heading(g['heading']))
                for grid in keyrows(g):rows.append(table(grid))
            need_heading=not g['keyTable']
            for t in g['items']:
                if not t['lines']:
                    if g['choice'] and g['keyTable']:
                        rows.append('% PaperKit-Key '+str(t['serial'])+' '+g['keys'][t['serial']-1][1])
                    continue
                rows.append(r'\pkStart')
                if need_heading:
                    rows.append(heading(g['heading']))
                    need_heading=False
                rows.append('% PaperKit-Solution '+str(t['serial']))
                lines=[(r'\textbf{'+k+r'}　' if k!='答案' else '')+body(v) for k,v in t['lines']]
                compact=g['choice'] and t['lines'][0][0]=='答案' and len(lines)>1 and t['lines'][1][0]=='解析' and len(lines[0])<=6
                lines=[r'\pkPart{'+key+'}'+line for (key,_),line in zip(t['lines'],lines)]
                if compact and len(lines[1])<45:
                    lines=[lines[0]+'　'+lines[1],*lines[2:]]
                rows.append(r'\textbf{'+str(t['num'])+'.} '+r'\par '.join(lines)+r'\par\medskip')
                rows.append('% PaperKit-End')
                rows.append(r'\pkFinish')
    if p['endNote'] or (d.get('marks') and d['opts'].get('preset')=='skill'):
        if last and not p['answers']:rows.append(r'\clearpage')
        notes=[p['endNote']] if p['endNote'] else []
        if d['opts'].get('preset')=='skill':
            notes.extend('原图 '+str(m['page'])+' · '+str(m['note']) for m in d.get('marks',[]))
        p=dict(p,endNote='　'.join(notes))
        rows.extend([heading('整理说明'),r'{\small '+plain(p['endNote'])+r'\par}'])
    rows.append(r'\label{pkLast}\end{document}')
    return '\n'.join(rows)


