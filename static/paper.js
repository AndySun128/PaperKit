function renderPaper(el,d){
 el.replaceChildren()
 function add(tag,text,page=false,parent=el){
  let e=document.createElement(tag); if(page)e.className='newpage'
  parent.append(e)
  for(let p of text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|【待核】)/g)){
   if(p.startsWith('$')&&p.endsWith('$')&&p.length>1){
    let s=document.createElement('span'),n=p.startsWith('$$')?2:1
    try{katex.render(p.slice(n,-n),s,{displayMode:n===2,trust:false,maxSize:20,maxExpand:500,strict:'ignore'})}
    catch{s.textContent=p;s.style.color='#be481c';s.title='请检查 LaTeX 公式'}
    e.append(s)
   }else if(p==='【待核】'){let m=document.createElement('mark');m.textContent=p;e.append(m)}
   else e.append(p)
  }
  return e
 }
 el.classList.toggle('exam',Boolean(d.exam))
 if(d.exam){renderExam(el,d,add);return}
 add('h2',d.name)
 let last=false,answers=[]
 d.questions.forEach((q,i)=>{
  const r=d.opts.rules?.[q.type]||{}
  const e=add('section',(i+1)+'.  '+q.text,i>0&&(last||r.solo))
  if(!r.solo&&r.gap)e.style.paddingBottom=(6+Math.min(200,Math.max(0,+r.gap)))+'mm'
  if(q.source)add('div','来源：'+q.source,false,e).className='origin'
  for(let f of q.figures||[]){
   if(!f.render)continue
   let fig=document.createElement('figure')
   fig.style.paddingBlock=Math.max(0,Math.min(40,+(f.gap??d.opts.figureGap??3)))+'mm'
   drawFigure(fig,f,add);e.append(fig)
  }
  last=r.solo
  const a=[d.opts.answer&&q.answer&&'答案　'+q.answer,d.opts.analysis&&q.analysis&&'解析　'+q.analysis,d.opts.point&&q.point&&'知识点　'+q.point,d.opts.score&&q.score&&'建议得分点　'+q.score].filter(Boolean)
  if(a.length)answers.push((i+1)+'.  '+a.join('\n'))
 })
 if(answers.length){add('h2','参考答案与解析',true);answers.forEach(a=>add('section',a))}
}

function drawFigure(parent,f,add){
 let a=f.render
 if(!a)return
 if(f.kind==='原图'){
  let img=document.createElement('img');img.src='data:image/jpeg;base64,'+f.jpeg
  img.style.cssText='display:block;object-fit:contain;max-height:165mm;max-width:100%;width:'+Math.max(20,Math.min(155,+(f.width||85)))+'mm'
  img.alt=f.caption||'试题配图';parent.append(img);return
 }
 if(a.rows){
  const table=document.createElement('table')
  a.rows.forEach((row,i)=>{
   let tr=table.insertRow()
   row.forEach(v=>{
    if(add)add(i?'td':'th',v,false,tr)
    else tr.insertCell().textContent=v
   })
  })
  parent.append(table);return
 }
 function tag(k,attrs,p){
  let e=document.createElementNS('http://www.w3.org/2000/svg',k)
  for(let [key,value] of Object.entries(attrs))e.setAttribute(key,value)
  p.append(e);return e
 }
 const svg=tag('svg',{viewBox:'0 0 '+a.w+' '+a.h,fill:'none',stroke:'#14212a','stroke-width':.25,'stroke-linejoin':'round'},parent)
 const electric=String(f.kind).includes('电路')||(f.items||[]).some(item=>['resistor','ammeter','voltmeter','battery','capacitor','lamp','wire','switch','closed'].includes(item?.[0]))
 svg.style.width=(a.w*(electric ? 0.8 : 1))+'mm';svg.style.height='auto';svg.style.maxWidth='100%'
 for(let [k,p] of a.shapes){
  if(k==='label'){tag('text',{x:p[0],y:p[1],'font-size':3.8,'font-family':'SimSun,serif','dominant-baseline':'central','text-anchor':'middle',stroke:'none',fill:'#14212a'},svg).textContent=p[2]}
  else if(k==='circle'||k==='dot')tag('circle',{cx:p[0],cy:p[1],r:p[2],fill:k==='dot'?'#14212a':'none'},svg)
  else{
   let points=p.map(pt=>pt.join(',')).join(' ')
   tag('polyline',{points,'stroke-dasharray':k==='dashed'?'1.5 1':'none'},svg)
   if(k==='arrow'){
    let [[x,y],[u,v]]=p,t=Math.atan2(v-y,u-x)*180/Math.PI
    tag('path',{d:'M0 0 L-3 1 L-2.4 0 L-3 -1 Z',fill:'#14212a',transform:'translate('+u+' '+v+') rotate('+t+')'},svg)
   }
  }
 }
}

function renderExam(el,d,add){
 const p=d.exam
 const box=(cls,parent=el)=>{
  let e=document.createElement('div');e.className=cls;parent.append(e);return e
 }
 const line=(cls,s,parent=el)=>{
  if(!s)return
  let e=add('div',s,false,parent);e.className=cls;return e
 }
 const table=(rows,parent,kind='')=>{
  let table=document.createElement('table');table.className='points '+kind
  for(const row of rows){
   const tr=table.insertRow()
   for(let v of row)tr.insertCell().textContent=v
  }
  parent.append(table)
 }
 const choices=(g,parent,empty)=>{
  for(let i=0;i<g.keys.length;i+=10){
   const list=g.keys.slice(i,i+10)
   table([['题号',...list.map(a=>a[0])],['答案',...list.map(a=>empty?'':a[1])]],parent,empty?'':'keys')
  }
 }
 let css=document.createElement('style')
 let safe=Array.from(p.header,c=>'\\'+c.codePointAt(0).toString(16)+' ').join('')
 const cell='width:50%;border-bottom:.5pt solid #444;margin-bottom:3mm;vertical-align:bottom;padding-bottom:1mm;font:10pt SimSun,serif;color:#333;'
 css.textContent='@page pkbody{size:A4;margin:23mm 22mm 18mm;@top-left{content:"'+safe+'";text-align:left;'+cell+'}@top-right{content:"第 " counter(page) " 页";text-align:right;'+cell+'}}'
 el.append(css)
 if(p.cover){
  const c=box('front')
  line('course',p.course,c);line('course',p.period||'期末试题',c);line('tag',p.tag,c)
  const info=box('coverInfo',c)
  line('coverTitle',p.title,info);line('details',p.detail,info)
  line('note','说明：'+p.note,c)
  line('foot',p.answers?'试题与解析':'试题',c)
 }
 const top=box('examhead')
 line('institution',p.school,top);line('examtitle',p.title,top)
 line('period',p.period,top);line('details',p.detail,top)
 if(p.scoreRows.length)table(p.scoreRows,el)
 let first=true,previous=false
 for(let g of p.groups){
  for(let [j,t] of g.items.entries()){
   let q=d.questions[t.i],section=box('questionBlock'+(!first&&(g.solo||previous||(g.pair&&j%2===0))?' newpage':''))
   if(j===0){
    line('group',g.heading,section)
    if(p.blank&&g.choice)choices(g,section,true)
   }
   if(t.progress)line('ordinal',t.progress,section)
   const row=box(t.side?'paired':'standalone',section)
   const text=box('prompt',row)
   const no=document.createElement('strong')
   no.textContent=t.num+'.  ';text.append(no)
   add('span',q.text,false,text)
   if(q.source)line('origin','来源：'+q.source,text)
   for(let f of q.figures||[]){
    const fig=document.createElement('figure')
    fig.style.paddingBlock=Math.max(0,Math.min(40,+(f.gap??d.opts.figureGap??3)))+'mm'
    drawFigure(fig,f,add);row.append(fig)
   }
   if(g.pair&&j%2===0)section.style.minHeight='117mm'
   if(!g.solo&&!g.pair&&g.gap)section.style.paddingBottom=g.gap+'mm'
   first=false;previous=g.solo||(g.pair&&j===g.count-1)
  }
 }
 if(p.answers){
  line('answersTitle newpage','参考答案与解析')
  for(let g of p.groups){
   if(!g.keyTable&&!g.items.some(t=>t.lines.length))continue
   line('group',g.heading)
   if(g.keyTable)choices(g,el,false)
   for(let t of g.items){
    if(!t.lines.length)continue
    const ans=box('solution')
    let num=document.createElement('strong');num.textContent=t.num+'.  ';ans.append(num)
    let pieces=t.lines.map(([key,v])=>['答案','解析'].includes(key)?v:key+'　'+v)
    if(g.choice&&t.lines[0][0]==='答案'&&t.lines[1]?.[0]==='解析'&&pieces[0].length<=6)pieces=[pieces[0]+'　'+pieces[1],...pieces.slice(2)]
    add('span',pieces.join('\n'),false,ans)
   }
  }
 }
 if(p.endNote){line('group','说明');line('solution',p.endNote)}
}
