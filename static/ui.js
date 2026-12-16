const $=s=>document.querySelector(s), V=$('#view')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>'
const btn=(act,k,t='',cls='icon',id='')=>`<button class="${cls}" data-act="${act}" data-id="${esc(id)}" title="${esc(t||({'up':'上移','down':'下移','remove':'移除','zoom':'放大','shrink':'缩小','prev':'上一张','next':'下一张','delq':'删除此题'}[act]||''))}">${k?icon(k):''}${esc(t)}</button>`
const head=(k,t)=>'<h2>'+icon(k)+esc(t)+'</h2>'
const lead=(title,sub,extra='')=>`<div class="between lead"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${extra}</div>`
const checked=b=>b?'checked':''
const options=(arr,v)=>arr.map(t=>`<option ${v==t?'selected':''}>${esc(t)}</option>`).join('')
const field=(t,n,v,type='text',ph='')=>`<label class="field">${t}<input id="${n}" type="${type}" value="${esc(v)}" placeholder="${esc(ph)}"></label>`
const types=['选择题','填空题','解答题','其他']
const fresh=()=>({preset:'skill',calcLayout:'pair',continuous:true,side:true,answer:false,analysis:false,depth:'标准',score:false,point:false,figureGap:3,format:'',rules:Object.fromEntries(types.map((t,i)=>[t,{gap:0,solo:false}]))})
const nav={home:['scan-text','识别工作台'],intake:['folder-open','导入试卷'],generate:['wand-sparkles','知识库生成'],history:['history','试卷库'],library:['library','学科知识库'],settings:['settings-2','模型配置'],agent:['cable','Agent 接口']}
let config,lib,files=[],opts=fresh(),doc,tab='edit',page=1,zoom=100,dirty=false,screen='',timer,subject='',busy=false
function toast(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,4300)}
async function api(path,data,binary=false){
 let res=await fetch('/api/'+path,{headers:{'X-PaperKit':'1','Content-Type':'application/json'},...(data?{method:'POST',body:JSON.stringify(data)}:{})})
 if(!res.ok)throw Error((await res.json()).error||'请求失败')
 return binary?res.blob():res.json()
}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
const ready=()=>config.roles[0].hasKey||config.roles[0].url.startsWith('http://')
function frame(k){
 screen=k;window.scrollTo(0,0)
 $('nav').innerHTML=Object.entries(nav).map(([id,[ic,t]],i)=>(i===0?'<small>工作空间</small>':i===5?'<small>系统设置</small>':'')+btn(id,ic,t,(k===id||k==='review'&&id===(doc?.readonly?'history':'home'))?'active':'')).join('')
 $('#crumb').innerHTML='<span class="muted">卷研</span>'+icon('chevron-right')+(nav[k]?.[1]||(doc?.readonly?'原件阅读':'校对与导出'))
 $('#status').innerHTML=icon('cpu')+esc(ready()?(config.shared?config.roles[0].model:'多模型协作'):'配置 API')+icon('chevron-right')
}
const presets=['简洁版','大学物理 · 封面分节','概率统计 · 封面分节','电路 · 评分表','试卷精排 · 作答留白']
const presetIds=['simple','physics','probability','circuit','skill']
function simpleRules(){return Object.fromEntries(types.map((t,i)=>[t,{gap:[0,10,45,0][i],solo:false}]))}
function applyPreset(o,id){
 const standard=id!=='simple',circuit=id==='circuit'
 Object.assign(o,{preset:id,cover:standard&&!circuit&&id!=='skill',calcLayout:id==='skill'?'pair':'flow',continuous:circuit||id==='skill',scoreTable:circuit,blankTable:circuit,side:true})
 o.rules=standard?Object.fromEntries(types.map((t,i)=>[t,{solo:i===2&&id!=='skill',gap:0}])):simpleRules()
}
function examControls(o){
 const index=Math.max(0,presetIds.indexOf(o.preset))
 const inputs=[['course','课程名','跟随科目'],['examTitle','卷面标题','跟随试卷标题'],['school','学校','可选'],['period','考试年月','如 2024 年 1 月'],['duration','考试时间','如 120 分钟'],['examMode','考试形式','如 闭卷'],['examNote','封面说明','留空自动生成'],['endNote','卷末说明','可注明缺图、勘误或存疑题号']]
 return '<label class="field"><b>导出版式</b><select id="preset">'+options(presets,presets[index])+'</select></label>'+
 (!index?'':'<div class="row wrap">'+[['cover','独立封面'],['continuous','连续题号'],['side','插图居右'],['scoreTable','卷首评分表'],['blankTable','选择题答题栏']].map(([k,t])=>'<label><input type="checkbox" data-opt="'+k+'" '+checked(o[k])+'>'+t+'</label>').join('')+'</div>'+
 '<details><summary>卷头信息与分值</summary><div class="stack">'+inputs.map(([k,t,ph])=>'<label class="field">'+t+'<input data-meta="'+k+'" value="'+esc(o[k]||'')+'" placeholder="'+ph+'"></label>').join('')+
 '<small>填写各题型每题分值，全部填写后自动合计满分。</small><div class="fields">'+types.map((t,i)=>'<label>'+t+'<input type="number" min="0" step="0.5" data-mark="'+i+'" value="'+esc(o.marks?.[t]||'')+'"></label>').join('')+'</div></div></details>')
}
function layout(o){
 return `<div class="stack">
 ${head('layout-template','排版设置')}
 ${examControls(o)}
 <label class="field">PDF 导出引擎<select data-meta="pdfEngine"><option value="latex">LaTeX 双轮编译 · 推荐</option><option value="browser" ${o.pdfEngine==='browser'?'selected':''}>浏览器打印 · 兼容模式</option></select></label>
 <small>精排版自动对齐选项，短题整题换页，右图限高 38 mm。导出时可逐页核对 PDF。</small>
 <div class="between"><b>内容选项</b><small>附于卷末</small></div>
 <div class="between wrap">${['answer','analysis'].map((k,i)=>`<label><input class="switch" type="checkbox" data-opt="${k}" ${checked(o[k])}>${['添加答案','添加解析'][i]}</label>`).join('')}</div>
 <div class="between wrap">${['point','score'].map((k,i)=>`<label><input class="switch" type="checkbox" data-opt="${k}" ${checked(o[k])}>${['考查知识点','建议得分点'][i]}</label>`).join('')}</div>
 <div class="fields"><label>解答详略<select id="depth">${options(['简明','标准','详细'],o.depth)}</select></label>
 <label>图表留白 (mm)<input id="figureGap" type="number" min="0" max="40" value="${o.figureGap??3}"></label></div>
 <hr><div class="between"><b>题型排版</b>${btn('resetRules','rotate-ccw','重置','link small')}</div>
${o.preset==='skill'?'<label class="field">计算题分页<select id="calcLayout">'+[['pair','每页两题 · 均分留白'],['solo','每页一题 · 大幅留白'],['flow','连续排版 · 自定留白']].map(([k,v])=>'<option value="'+k+'" '+((o.rules['解答题'].solo?'solo':o.calcLayout||'flow')===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>':''}
 <div class="rules"><small>题目类型</small><small>留白 (mm)</small><small>独占一页</small>${types.map((t,i)=>`<span>${t}</span><input type="number" min="0" max="200" data-gap="${i}" value="${+o.rules[t].gap}" ${o.rules[t].solo||(i===2&&o.calcLayout==='pair')?'disabled':''}><input type="checkbox" data-solo="${i}" ${checked(o.rules[t].solo)}>`).join('')}</div>
 <hr><label class="field"><b>试卷命名</b><select id="naming"><option value="auto">自动生成标题</option><option value="format" ${o.format?'selected':''}>格式化命名</option></select></label>
 <div id="fmtBox" ${o.format?'':'hidden'}><input id="fmt" value="${esc(o.format||'{日期}_{科目}_{标题}')}"><small>可用 {日期} {科目} {标题} {题数}</small></div></div>`
}
function home(){
 frame('home')
 V.innerHTML=lead('识别工作台','上传图片识别，或直接导入已有的 LaTeX、PDF 和 Word 试卷。','<div class="steps"><b>1</b> 上传试卷<i></i><b>2</b> 识别校对<i></i><b>3</b> 导出</div>')+`
 <div class="grid"><div class="stack">
 <div class="box stack"><div class="between">${head('files','试卷文件')}${btn('demo','eye','体验示例','link')}</div>
 <div id="upload"></div><div class="row wrap"><button class="grow" data-act="pickTex">${icon('file-code-2')}导入 .tex 文件</button><button class="grow" data-act="pasteTex">粘贴 LaTeX 源码</button></div>${callFields('home',[0,1,2])+moreCalls('home','verify',0,'二次复核图表')}
 <label><input type="checkbox" id="verifyFigures">对照原图二次复核图表 <small>每批额外调用一次识图模型</small></label>
 <div class="between wrap"><span class="row muted small">${icon('scan-line')} 自动圈选模糊与缺失区域</span><span class="badge">${icon('library')} 自动分类入库</span></div></div>
 <div class="box"><div class="between">${head('clock-3','最近试卷')}${btn('history','chevron-right','全部','link')}</div>
 ${lib.docs.length?lib.docs.slice(0,3).map(entry).join(''):'<div class="empty">'+icon('files')+'完成识别后，试卷会保存在这里</div>'}</div></div>
 <div class="box stack"><div id="layout">${layout(opts)}</div>
 <button class="primary big" data-act="start">${icon('sparkles')}开始识别<span id="count"></span></button>
 <small class="center" id="providerHint">${ready()?'图片发送至 '+esc(config.roles[0].provider)+' · '+(config.shared?'单模型':'多模型协作'):'首次识别请先配置模型与 API Key'}</small></div></div>`
 upload()
}
function upload(){
 $('#count').textContent=files.length?' · '+files.length+' 张':''
 $('#upload').innerHTML=files.length?`<div class="files">${files.map((x,i)=>`<div class="entry"><small>${i+1}</small><img class="thumb" src="${x.url}"><span class="grow truncate">${esc(x.file.name)}</span>${btn('up','arrow-up','','icon',i)}${btn('down','arrow-down','','icon',i)}${btn('remove','x','','icon',i)}</div>`).join('')}</div><div class="between">${btn('pick','plus','继续添加','link')}${btn('clear','','清空','link')}</div>`:`<div class="drop" data-act="pick"><img src="cover.svg"><h3>拖放试卷文件到这里</h3><span class="muted">支持 .tex、PDF、Word、图片和配图 ZIP</span>${btn('pick','plus','选择文件','primary')}</div>`
}
function add(list){
 for(let file of list)if(/^image\/(jpeg|png|webp)$/.test(file.type))files.push({file,url:URL.createObjectURL(file)})
 else toast('请使用 JPG、PNG 或 WebP 图片')
 upload()
}
function routeFiles(input){
 const list=Array.from(input)
 const docs=list.filter(f=>supported.test(f.name))
 if(screen==='intake'){queueDocs(list);return}
 if(screen!=='home'||busy)return
 const other=list.filter(f=>!supported.test(f.name))
 if(other.length)add(other)
 if(docs.length){
  importOpts=structuredClone(opts)
  intake();queueDocs(docs)
  if(other.length)toast('文档已加入导入列表，所选图片保留在识别工作台')
 }
}
$('#file').onchange=e=>{routeFiles(e.target.files);e.target.value=''}
document.ondragover=e=>{e.preventDefault();$('.drop')?.classList.add('drag')}
document.ondragleave=()=>$('.drop')?.classList.remove('drag')
document.ondrop=e=>{
 e.preventDefault();if(busy)return
 const list=[...e.dataTransfer.files]
 if(cropState){if($('#insertFile'))insertFile(list[0]);return}
 routeFiles(list)
}
document.onpaste=e=>{if(cropState&&$('#insertFile')&&e.clipboardData.files.length){e.preventDefault();insertFile(e.clipboardData.files[0]);return}if(!busy&&e.clipboardData.files.length)routeFiles(e.clipboardData.files)}
const to64=f=>new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f.file)})
async function start(demo){
 if(!demo&&!files.length)return $('#file').click()
 opts.verifyFigures=!!$('#verifyFigures')?.checked
 let choices=calls('home'),modelId=choices[0]?.modelId,m=config.models.find(m=>m.id===modelId)
 if(!demo&&!m?.hasKey&&!m?.url.startsWith('http://')){settings();return toast('请填写并保存 API Key，已选图片会保留')}
 if(!demo&&files.reduce((a,f)=>a+f.file.size,0)>178*1024**2)throw Error('单次图片总量请控制在 178 MB 内')
 busy=true
 V.innerHTML='<div class="box progress">'+icon('loader-circle')+'<h2 id="step">准备图片</h2><p>请保持此页面打开，完成后自动进入校对。</p></div>'
 try{
  let {id}=await api('jobs',{demo,modelId,calls:choices,images:demo?[]:await Promise.all(files.map(to64)),opts:demo==='physics'?{...fresh(),...(genOpts.preset?genOpts:{}),answer:true,analysis:true,score:true,point:true}:opts})
  for(;;){
   let s=await api('jobs/'+id)
   if(s.state==='error')throw Error(s.error)
   if(s.state==='done')break
   $('#step').textContent=s.step;await delay(650)
  }
  if(!demo){files.forEach(f=>URL.revokeObjectURL(f.url));files=[]}
  await openDoc(id)
 }catch(e){home();throw e}finally{busy=false}
}
const providers={'OpenAI':['https://api.openai.com/v1','gpt-4.1-mini'],'Gemini':['https://generativelanguage.googleapis.com/v1beta/openai','gemini-2.5-flash'],'DeepSeek':['https://api.deepseek.com','deepseek-flash'],'MiniMax':['https://api.minimaxi.com/v1','MiniMax-M2.5'],'MiMo':['https://api.xiaomimimo.com/v1','mimo-v2.5'],'自定义':['http://127.0.0.1:11434/v1','']}
function historyPage(){
 frame('history')
 V.innerHTML=lead('试卷库','逐卷阅读、管理标签与归档。已归档的原卷自动汇入学科知识库。',btn('intake','folder-open','导入过往试卷','primary'))+'<div class="box stack"><input id="search" placeholder="搜索名称、科目、考试年份或归档状态"><div id="results"></div></div>'
 setupSelection()
}
function library(){
 frame('library')
 let names=Object.keys(lib.stats)
 if(!names.includes(subject))subject=names[0]
 let s=lib.stats[subject]
 V.innerHTML=lead('学科知识库','按科目独立汇总，校对保存后自动更新。示例卷不参与统计。')
 if(!s){V.innerHTML+='<div class="box progress">'+head('book-open','还没有学科资料')+btn('home','plus','识别第一份试卷','primary')+'</div>';return}
 const bars=(obj,t)=>'<div class="box stack"><h2>'+t+'</h2>'+Object.entries(obj).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div><div class="between">${esc(k)}<b>${v}</b></div><div class="bar"><div style="width:${100*v/Math.max(...Object.values(obj))}%"></div></div></div>`).join('')+'</div>'
 let h=s.history.slice(-8),points=Object.keys(s.points).sort((a,b)=>s.points[b]-s.points[a]).slice(0,6)
 V.innerHTML+=`<div class="stack"><div class="tabs">${names.map(n=>btn('sub','book-open',n,n===subject?'active':'',n)).join('')}</div>
 <div class="stats">${bars(s.points,'考查知识点')+bars(s.methods,'考查方式')+bars(s.types,'题型分布')}</div>
 <div class="box stack scroll">${head('history','知识点趋势 · 最近 8 份')}<small>按入库顺序，统计高频知识点在各卷出现的题数</small>
 <table><thead><tr><th>试卷</th>${points.map(p=>'<th>'+esc(p)+'</th>').join('')}</tr></thead><tbody>${h.map(d=>'<tr><td>'+esc(d.name)+'</td>'+points.map(p=>'<td class="center">'+(+d.points[p]||0)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>
 <div class="box stack">${head('notebook-pen','历次命题风格')}${lib.docs.filter(d=>d.archived&&!d.demo&&!d.mode&&d.subject===subject).map((d,i)=>entry(d)+'<p>'+esc(s.history.at(-1-i).style||'暂无总结')+'</p>').join('')}</div></div>`
}
function agent(){
 frame('agent')
 V.innerHTML=lead('Agent 接口','通过本地 HTTP API 或配套的 Skill 连接其他智能体。')+`<div class="stack narrow"><div class="box stack">${head('cable','本机访问')}<code>${location.origin}/api</code>
 <div>鉴权使用 Authorization: Bearer &lt;token&gt;。令牌可以读取试卷、修改内容和触发模型调用，请仅交给可信的本机应用。</div><div>${btn('token','copy','复制访问令牌','primary')}</div></div>
 <div class="box stack">${head('file-code-2','集成方法')}<p>将应用目录中的 skills/paperkit 文件夹复制到 Agent 的技能目录，按 SKILL.md 设置环境变量。也可直接使用随附 client.py。</p>
 <pre>POST /api/jobs          上传识别
GET  /api/jobs/{id}     任务进度
GET  /api/papers/{id}   读取题目与圈选
POST /api/read          识别阅读并归档
POST /api/metadata      修改标签
GET  /api/original/{id} 下载原件
POST /api/save          保存校对
GET  /api/library       学科统计
GET  /api/pdf/{id}      下载 PDF
GET  /api/tex/{id}      下载 LaTeX</pre></div></div>`
}
