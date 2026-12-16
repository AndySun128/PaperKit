"""Self-contained raster figures. Original pages are never overwritten."""
import base64, io, re, zipfile
from PIL import Image, ImageOps

CROP_GUIDE="""实物照片、显微图、复杂装置、地图及不能准确重绘的配图不要勉强矢量化。将该图加入对应题目的figures，格式为 {"kind":"原图","box":[x1,y1,x2,y2],"caption":"图中条件和标注的简要说明"}。box为在题目所在整页图像上的千分坐标，左上为原点，保留图内文字、刻度与图注，排除题干和答案。无法确定请标记待核。简单电路仍按电路图重绘。"""
def raster(im,caption='',width=85):
    im=ImageOps.exif_transpose(im)
    im.thumbnail((1900,2100))
    if im.mode!='RGB':
        rgba=im.convert('RGBA')
        im=Image.new('RGB',rgba.size,'white')
        im.paste(rgba,mask=rgba.getchannel('A'))
    out=io.BytesIO()
    im.save(out,'JPEG',quality=94)
    return dict(kind='原图',jpeg=base64.b64encode(out.getvalue()).decode(),caption=str(caption),width=max(20,min(155,round(width))))

def cut(path,box,caption=''):
    with Image.open(path) as im:
        x,y,u,v=[max(0,min(1000,float(n))) for n in box]
        left,top,right,bottom=[round(n*t/1000) for n,t in zip((x,y,u,v),im.size*2)]
        if right-left<8 or bottom-top<8:raise ValueError('框选区域过小，请重新选择')
        result=raster(im.crop((left,top,right,bottom)),caption,(u-x)*.17)
        result.update(box=[x,y,u,v])
        return result

def validate(f):
    b=base64.b64decode(f['jpeg'],validate=True)
    if len(b)>12*1024*1024:raise ValueError('配图过大')
    with Image.open(io.BytesIO(b)) as im:
        if im.format!='JPEG' or im.width*im.height>12000000:raise ValueError('无效图片')
        im.verify()
    return b

def for_prompt(f):
    return {k:v for k,v in f.items() if k not in ('render','jpeg')}

def photo_names(d):
    for i,q in enumerate(d['questions'],1):
        for j,f in enumerate(q.get('figures') or [],1):
            if f.get('kind')=='原图':yield f'figures/q{i}-{j}.jpg',f

def package(d,source):
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
        if d.get('opts',{}).get('preset')=='skill':
            pre,body=source.split(r'\begin{document}',1)
            z.writestr('main.tex',pre+r'\begin{document}'+'\n'+r'\input{paper.tex}'+'\n'+r'\end{document}')
            def separate(m):
                name='figures/diagram-'+str(len(z.namelist()))+'.tex'
                z.writestr(name,m[0])
                return r'\input{'+name+'}'
            z.writestr('paper.tex',re.sub(r'\\begin\{tikzpicture\}.*?\\end\{tikzpicture\}',separate,body.split(r'\end{document}')[0],flags=re.S))
            z.writestr('README.md','# 试卷精排\n\n在本目录运行两遍 xelatex main.tex。需要 ctex、amsmath、amssymb、geometry、xcolor、TikZ、adjustbox 和 graphicx。正文在 paper.tex，图形和原图在 figures 目录（如有）。\n')
        else:z.writestr('main.tex',source.encode('utf8'))
        for name,f in photo_names(d):z.writestr(name,validate(f))
    return buf.getvalue()

