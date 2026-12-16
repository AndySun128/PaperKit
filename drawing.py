"""Single geometry model for SVG preview, printable TikZ and preflight."""
from math import hypot,isfinite,cos,sin,pi
from html import escape
import unicodedata,re

GUIDE="""每题额外返回 figures 数组。无图表为空，有多图须逐个重建，禁止只写“如图”。每个表格为 {"kind":"表格","rows":[["名称","$x$"],["值","1"]]}，第一行为表头，逐格保留原始数值与单位。每个电路或示意图为 {"kind":"电路图或物理示意图","w":100,"h":55,"items":[["wire",10,10,30,10],["resistor",30,10,60,10],["label",45,4,"R₁"]]}。坐标单位mm，左上原点，向右向下，宽40至145，高20至160。items支持：
["line"或"wire"或"arrow"或"dashed"或"rect"或"resistor"或"battery"或"switch"或"closed"或"lamp"或"spring"或"capacitor"或"ammeter"或"voltmeter",x1,y1,x2,y2]，rect是两对角点，电学元件是两个接线端（电池长极靠起点）。["circle"或"dot",中心x,中心y,半径]，["arc",圆心x,圆心y,半径,起始度,终止度]按顺时针为正，["poly",x1,y1,x2,y2,x3,y3,...]闭合轮廓，["label",中心x,中心y,"短纯文本"]，标签用Unicode上下标而非LaTeX。严格匹配原图比例、相对位置、接点、导线连通关系、开关状态、方向、箭头、斜面角度、受力点和标注。导线不得穿过元件，电阻用矩形。不可臆造缺失细节，有歧义写【待核】并标记。"""
def number(x):
    f=float(x)
    if not isfinite(f) or abs(f)>1000:raise ValueError('坐标超出范围')
    return round(f,3)
def width(s):return sum(3.9 if unicodedata.east_asian_width(c) in 'WF' else 2.3 for c in s)
def overlap(a,b):
    return min(a[2],b[2])>max(a[0],b[0]) and min(a[3],b[3])>max(a[1],b[1])
def hit(box,line):
    x,y,u,v=box
    a,b,c,d=line
    lo,hi=0,1
    for p,q in [(a-c,a-x),(c-a,u-a),(b-d,b-y),(d-b,v-b)]:
        if p==0:
            if q<0:return False
        elif p<0:lo=max(lo,q/p)
        else:hi=min(hi,q/p)
    return lo<=hi

def circuit(fig):
    return '电路' in str(fig.get('kind','')) or any(isinstance(v,list) and v and v[0] in ('resistor','ammeter','voltmeter','battery','capacitor','lamp','wire','switch','closed') for v in fig.get('items',[]) or [])

def layout(fig):
    if fig.get('kind')=='原图':
        from attachments import validate
        validate(fig)
        return dict(photo=True,notes=[])
    notes=[];shapes=[];labels=[];lines=[];components=[];placed=[]
    if fig.get('kind')=='表格':
        rows=fig.get('rows',[])
        if not rows or not all(isinstance(r,list) and r for r in rows):raise ValueError('缺少表格数据')
        n=max(map(len,rows))
        if min(map(len,rows))!=n:notes.append('各行列数不同，空缺已补齐，请核实合并单元格')
        rows=[[str(x) for x in r]+['']*(n-len(r)) for r in rows]
        if sum(max(map(width,c))+5 for c in zip(*rows))>165:notes.append('表格较宽，请检查缩放后的字号与换行')
        if len(rows)>28:notes.append('表格较高，建议分表')
        return dict(rows=rows,notes=notes)
    w=max(40,min(150,number(fig.get('w',100))))
    h=max(20,min(170,number(fig.get('h',55))))
    def path(pts,style='line'):
        pts=[(number(x),number(y)) for x,y in pts]
        shapes.append([style,pts])
        for a,b in zip(pts,pts[1:]):lines.append((*a,*b))
    def circ(x,y,r,fill=False):
        if r<=0:raise ValueError('半径需为正')
        shapes.append(['dot' if fill else 'circle',[x,y,r]])
        for j in range(24):
            t=j*pi/12;u=t+pi/12
            lines.append((x+r*cos(t),y+r*sin(t),x+r*cos(u),y+r*sin(u)))
    def draw(k,args):
        if k=='label':
            x,y,s=args
            labels.append((number(x),number(y),str(s)));return
        a=list(map(number,args))
        if k in ('circle','dot'):
            if k=='dot' and len(a)==2:a.append(0.7)
            circ(*a,fill=k=='dot');return
        if k=='arc':
            x,y,r,a0,a1=a
            if r<=0:raise ValueError()
            ang=[(a0+(a1-a0)*i/48)*pi/180 for i in range(49)]
            path([(x+r*cos(t),y+r*sin(t)) for t in ang]);return
        if k=='poly':
            if len(a)%2 or len(a)<6:raise ValueError()
            pts=list(zip(a[::2],a[1::2]));path(pts+[pts[0]]);return
        x,y,u,v=a
        if k=='rect':path([(x,y),(u,y),(u,v),(x,v),(x,y)]);return
        if k in ('line','wire','arrow','dashed'):path([(x,y),(u,v)],'line' if k=='wire' else k);return
        length=hypot(u-x,v-y)
        if length<2:raise ValueError('元件长度不足')
        dx=(u-x)/length;dy=(v-y)/length
        mx=(x+u)/2;my=(y+v)/2
        def at(t,s=0):return (mx+t*dx-s*dy,my+t*dy+s*dx)
        def seg(a,b):path([a,b])
        r=min(length*.4,{'battery':1.3,'capacitor':1.1,'switch':5,'closed':5,'resistor':6,'spring':length*.4}.get(k,4.2))
        z=2.2 if k in ('resistor','spring') else 4.2
        if k not in ('resistor','spring','battery','capacitor','switch','closed','ammeter','voltmeter','lamp'):
            raise ValueError('未知元件')
        corners=[at(t,s) for t in [-r,r] for s in [-z,z]]
        X,Y=zip(*corners)
        box=(min(X),min(Y),max(X),max(Y))
        if any(overlap(box,b) for b in components):notes.append('元件外框可能重叠')
        if length<7:notes.append('元件间距偏小')
        components.append(box)
        seg((x,y),at(-r));seg(at(r),(u,v))
        if k=='resistor':path([at(-r,-z),at(r,-z),at(r,z),at(-r,z),at(-r,-z)])
        elif k=='spring':path([at(-r)]+[at(-r+2*r*i/14,z*(-1)**i) for i in range(1,14)]+[at(r)])
        elif k in ('battery','capacitor'):
            seg(at(-r,-4),at(-r,4));b=2 if k=='battery' else 4;seg(at(r,-b),at(r,b))
        elif k in ('switch','closed'):
            circ(*at(-r),.65,True);circ(*at(r),.65,True)
            seg(at(-r),at(r,-4 if k=='switch' else 0))
        else:
            circ(mx,my,r)
            if k=='lamp':
                a=r/2**.5
                seg(at(-a,a),at(a,-a));seg(at(-a,-a),at(a,a))
            else:shapes.append(['label',[mx,my,'A' if k=='ammeter' else 'V']])
    items=fig.get('items') or []
    if len(items)>500:notes.append('图元超过 500 个，仅绘制前 500 个')
    wires=[]
    for i,item in enumerate(items[:500]):
        try:
            draw(item[0],item[1:])
            if item[0]=='wire':wires.append(lines[-1])
        except Exception:notes.append(f'第 {i+1} 个图元格式或长度异常，需校对')
    if not shapes:notes.append('缺少可绘制的图形')
    if any(hit((a+.2,b+.2,c-.2,d-.2),l) for a,b,c,d in components for l in wires):notes.append('导线可能穿过元件')
    if any(min(a,c)<0 or min(b,d)<0 or max(a,c)>w or max(b,d)>h for a,b,c,d in lines):notes.append('图形越过画布边界')
    for x,y,s in labels:
        half=width(s)/2+.8
        def rect(a,b):return a-half,b-2.6,a+half,b+2.6
        def clear(box):
            return (box[0]>=0 and box[1]>=0 and box[2]<=w and box[3]<=h and
                    not any(overlap(box,b) for b in placed+components) and not any(hit(box,l) for l in lines))
        offsets=[(0,0)]+[(r*a,r*b) for r in [2,4,6,8] for a,b in [(0,-1),(0,1),(1,0),(-1,0),(1,1),(-1,-1),(-1,1),(1,-1)]]
        for dx,dy in offsets:
            if clear(rect(x+dx,y+dy)):
                if dx or dy:notes.append('已避让标注 '+s)
                x+=dx;y+=dy;break
        else:notes.append('标注重叠或越界，请调整 '+s)
        placed.append(rect(x,y));shapes.append(['label',[x,y,s]])
    return dict(w=w,h=h,shapes=shapes,notes=list(dict.fromkeys(notes)))

def tikz(fig,plain,body):
    a=layout(fig)
    if 'rows' in a:
        n=len(a['rows'][0])
        out=[r'\begin{adjustbox}{max width=\linewidth}\begin{tabular}{|'+'c|'*n+r'}\hline']
        for row in a['rows']:out.append(' & '.join(body(v.replace('\n',' ')) for v in row)+r'\\ \hline')
        return '\n'.join(out+[r'\end{tabular}\end{adjustbox}'])
    out=[r'\begin{tikzpicture}[x=1mm,y=-1mm,line width=0.55pt,>=stealth,font=\small]',r'\path[use as bounding box] (0,0) rectangle ('+str(a['w'])+','+str(a['h'])+');']
    for k,p in a['shapes']:
        if k=='label':out.append(r'\node[inner sep=0pt] at '+f'({p[0]},{p[1]})'+' {'+labeltex(p[2],plain)+'};')
        elif k in ('circle','dot'):out.append(('\\fill' if k=='dot' else '\\draw')+f' ({p[0]},{p[1]}) circle ({p[2]}mm);')
        else:out.append('\\draw'+{'arrow':'[->]','dashed':'[dashed]'}.get(k,'')+' '+' -- '.join(f'({x},{y})' for x,y in p)+';')
    result='\n'.join(out+[r'\end{tikzpicture}'])
    return r'\scalebox{0.8}{%'+ '\n'+result+'}' if circuit(fig) else result

def inspect_doc(d):
    issues=[]
    for i,q in enumerate(d['questions'],1):
        for j,f in enumerate(q.get('figures') or [],1):
            try:a=layout(f)
            except Exception as e:raise ValueError(f'第{i}题图{j}格式错误：{e}')
            f['render']=a
            issues.extend(f'第{i}题 · 图{j}　{t}' for t in a['notes'])
    d['checks']=issues
    return d


SYMBOLS=dict(zip('αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΥΦΨΩ×±≈≤≥∞→←∠⊥∥',
                 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega times pm approx leq geq infty rightarrow leftarrow angle perp parallel'.split()))
def labeltex(s,plain):
    out=[]
    for c in s:
        if c in '₀₁₂₃₄₅₆₇₈₉':out.append('$ {}_{'+str('₀₁₂₃₄₅₆₇₈₉'.index(c))+'}$')
        elif c in '⁰¹²³⁴⁵⁶⁷⁸⁹':out.append('$ {}^{'+str('⁰¹²³⁴⁵⁶⁷⁸⁹'.index(c))+'}$')
        elif c=='°':out.append(r'$ {}^{\circ}$')
        elif c=='−':out.append('$-$')
        elif c in SYMBOLS:out.append('$\\'+SYMBOLS[c]+'$')
        else:out.append(plain(c))
    return ''.join(out)

def postcheck(a,metrics):
    errors=[];boxes=[];lines=[]
    for k,p in a['shapes']:
        if k=='label':continue
        if k in ('circle','dot'):
            x,y,r=p
            p=[(x+r*cos(j*pi/16),y+r*sin(j*pi/16)) for j in range(33)]
        if k=='arrow':
            (x,y),(u,v)=p
            l=hypot(u-x,v-y) or 1
            dx=(u-x)/l;dy=(v-y)/l
            for m in [-1,1]:lines.append((u,v,u-2.8*dx+m*dy,v-2.8*dy-m*dx))
        for t,b in zip(p,p[1:]):lines.append((*t,*b))
    for (x,y,s),(w,h) in zip([v for k,v in a['shapes'] if k=='label'],metrics):
        dx=w/2+.28;dy=h/2+.28
        box=(x-dx,y-dy,x+dx,y+dy)
        if box[0]<0 or box[1]<0 or box[2]>a['w'] or box[3]>a['h']:errors.append('标注越过画布 '+s)
        if any(overlap(box,b) for b in boxes):errors.append('标注互相遮挡 '+s)
        if any(hit(box,l) for l in lines):errors.append('标注与图线或箭头重叠 '+s)
        boxes.append(box)
    return errors
