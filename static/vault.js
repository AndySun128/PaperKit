function callFields(group,roles){
 const share=roles.includes(1)?'<label class="row"><input type="checkbox" checked id="'+group+'ShareSubjects">向归类模型提供已有科目名称</label>':''
 return share+roles.map(i=>{
  const key=group+i, shared=config.shared&&roles.includes(0)&&i!==0
  return '<div class="callfield stack" data-stage="'+i+'" data-group="'+group+'"><label class="field">'+['识图','阅读总结','生成答案与内容'][i]+'模型'+modelSelect(key+'Model',shared?'':config.pick[config.shared?0:i],config.models,shared?'跟随本次识图模型':'')+'</label><label class="field">附加提示词<textarea id="'+key+'Prompt" rows="2" placeholder="'+['例如保留题号，重点核对图表和卷头日期','例如按章节总结考点、常见考法和易错点','例如按步骤给出推导和分值'][i]+'"></textarea></label></div>'
 }).join('')
}
function calls(group){
 let out={}
 for(let el of document.querySelectorAll('[data-group="'+group+'"]')){
  const i=el.dataset.stage
  const parent=el.dataset.parent, modelId=el.querySelector('select').value,prompt=el.querySelector('textarea').value.trim()
  if(parent&&!modelId&&!prompt)continue
  out[i]={modelId:modelId||out[parent||0]?.modelId||(parent==='2'?$('#genModel')?.value:null),prompt}
 }
 if(out[1])out[1].shareSubjects=$('#'+group+'ShareSubjects').checked
 return out
}
function bindReadingMode(mode,target,group){
 let share=true
 mode.onchange=()=>{
  const current=$('#'+group+'ShareSubjects')
  if(current)share=current.checked
  target.innerHTML=mode.value==='local'?'':callFields(group,mode.value==='vision'?[0,1]:[1])
  if(mode.value!=='local')$('#'+group+'ShareSubjects').checked=share
 }
}
function moreCalls(group,stage,i,label){
 return '<details><summary>'+label+' · 单独设置模型与提示词</summary><div class="callfield stack" data-group="'+group+'" data-stage="'+stage+'" data-parent="'+i+'">'+modelSelect(group+stage, '',config.models,'跟随本次'+(i?'生成':'识图')+'模型')+'<label class="field">附加提示词<textarea rows="2" placeholder="可选，仅用于'+label+'"></textarea></label></div></details>'
}
function labels(d){
 return '<div class="row wrap tags"><span class="badge">'+esc(d.subject||'未分类')+'</span><span class="'+(d.archived?'badge':'muted')+'">'+(d.archived?'已归档':'未归档')+'</span>'+(d.readonly?'原件只读':'')+'<span>考试 '+esc(d.examTime||'时间待核')+'</span><span>添加 '+esc(d.created.slice(0,16).replace('T',' '))+'</span></div>'
}
function readerButtons(d){
 return '<div class="row wrap">'+btn('readPaper','scan-text','识别阅读','',d.id)+btn('editTags','pen-line','标签','link',d.id)+'</div>'
}
function entry(d){
 const check=screen==='history'?'<input class="paperPick" type="checkbox" aria-label="选择 '+esc(d.name+' '+d.importName)+'" value="'+d.id+'" '+checked(picked.has(d.id))+'>':'' 
 return '<div class="paperEntry">'+check+'<button class="openPaper" data-act="open" data-id="'+d.id+'">'+icon('file-text')+'<span class="grow"><b>'+esc(d.name)+'</b><small>'+esc([d.demo?'示例':d.mode,d.importName,d.count+' 题'].filter(Boolean).join(' · '))+'</small>'+labels(d)+'</span></button>'+readerButtons(d)+'</div>'
}
async function reader(id,edit){
 if(dirty)await saveDoc()
 const d=await api('papers/'+id),modal=document.createElement('dialog')
 modal.className='reader'
 const vision=d.pages
 modal.innerHTML='<div class="stack">'+head('file-text',edit?'修改试卷标签':'识别阅读')+'<b>'+esc(d.name)+'</b>'+labels(d)+(edit?
 field('科目','tagSubject',d.subject)+field('考试时间','tagDate',d.examTime,'text','YYYY / YYYY-MM / YYYY-MM-DD')+'<label><input type="checkbox" id="archive" '+checked(d.archived)+'> 已归档</label><small>仅已归档的原始试卷参与学科统计。取消归档仍保留原件和总结。</small>':
 '<label class="field">阅读方式<select id="readMode"><option value="local">本地阅读 · 不调用模型</option><option value="text">模型阅读 · 发送正文摘录与题干</option>'+(vision?'<option value="vision">模型识图 · 发送原页图片并总结</option>':'')+'</select></label><div id="readCalls" class="stack"></div><small>阅读后更新科目、考试时间、考点和命题总结，自动归档。原件和添加时间保持不变。</small>')+
 '<div id="response"></div><div class="row"><button id="dismiss">取消</button><button class="primary" id="confirmRead">'+(edit?'保存标签':'开始阅读并归档')+'</button></div></div>'
 document.body.append(modal);modal.onclose=()=>modal.remove();modal.showModal()
 $('#dismiss').onclick=()=>modal.close()
 if(!edit){
  const mode=$('#readMode')
  bindReadingMode(mode,$('#readCalls'),'reader')
  if(vision&&!d.readonly&&d.questions.every(q=>q.text.includes('【待核】扫描页')))mode.value='vision'
  mode.onchange()
 }
 $('#confirmRead').onclick=async()=>{
  const message=$('#response'),mode=$('#readMode')?.value
  try{
   modal.oncancel=e=>e.preventDefault()
   $('#confirmRead').disabled=$('#dismiss').disabled=true
   message.textContent='正在处理，请稍候…'
   await api(edit?'metadata':'read',edit?{id,subject:$('#tagSubject').value,examTime:$('#tagDate').value,archived:$('#archive').checked}:{id,ai:mode!=='local',vision:mode==='vision',calls:calls('reader')})
   modal.close()
   if(edit&&screen!=='review')await go(screen)
   else await openDoc(id)
   toast(edit?'标签已保存':'阅读完成，已归档')
  }catch(e){message.textContent=e.message;message.className='warn'}
  finally{modal.oncancel=null;modal.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }
}
function originalView(){
 V.innerHTML=lead(doc.name,'原件只读 · '+doc.importName,btn('original','download','下载原件','primary'))+
 '<div class="review"><div class="box stack"><div class="between">'+head('eye','只读预览')+(doc.pages?'<div class="row">'+btn('shrink','zoom-out')+btn('zoom','zoom-in')+btn('prev','chevron-left')+'<span id="page"></span>'+btn('next','chevron-right')+'</div>':'')+'</div>'+
 (doc.pages?'<div class="canvas"><div class="photo"></div></div><div id="notes"></div>':'<small>正文或源码预览，完整格式请下载原件。</small><pre class="originalText">'+esc(doc.rawPreview||doc.questions.map(q=>q.text).join('\n\n'))+'</pre>')+
 '</div><div class="stack box">'+labels(doc)+readerButtons(doc)+'<hr>'+head('book-open',doc.summarySource||'阅读摘要')+'<p>'+esc(doc.style||'点击识别阅读，提取考试时间与考点。')+'</p>'+
 (doc.warnings||[]).map(w=>'<div class="warn">'+esc(w)+'</div>').join('')+
 '<div class="row wrap">'+Object.entries(doc.topics||{}).map(([k,v])=>'<span class="badge">'+esc(k)+' · '+v+'</span>').join('')+'</div><div class="indexList">'+doc.questions.map((q,i)=>'<details><summary>'+(i+1)+' · '+esc(q.point||q.type)+'　'+esc(q.method)+'</summary><p>'+esc(q.text)+'</p></details>').join('')+'</div>'+btn('delete','trash-2','删除试卷','link')+'</div></div>'
 if(doc.pages)photo()
}
async function downloadSource(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(await api('original/'+doc.id,null,true));a.download=doc.importName;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

const picked=new Set()
function setupSelection(){
 const results=$('#results'),search=$('#search')
 const ids=new Set(lib.docs.map(d=>d.id))
 for(const id of picked)if(!ids.has(id))picked.delete(id)
 results.insertAdjacentHTML('beforebegin','<div class="batchBar between wrap"><div class="row wrap"><label><input type="checkbox" id="allVisible">全选当前结果</label><span id="pickCount" aria-live="polite"></span><button id="clearPicked" class="link">清空选择</button></div><div class="row wrap"><button id="batchRead" class="primary">'+icon('scan-text')+'批量识别阅读</button><button id="batchArchive">归档</button><button id="batchUndo">取消归档</button></div></div>')
 const all=$('#allVisible')
 let visible=[]
 function sync(){
  const n=visible.filter(d=>picked.has(d.id)).length
  all.checked=n>0&&n===visible.length
  all.indeterminate=n>0&&n<visible.length
  all.disabled=!visible.length
  $('#pickCount').textContent='已选 '+picked.size+' 份'+(picked.size>n?'（含筛选外 '+(picked.size-n)+' 份）':'')
  for(const b of document.querySelectorAll('.batchBar button'))b.disabled=!picked.size
 }
 function draw(){
  const q=search.value.trim().toLowerCase()
  visible=lib.docs.filter(d=>[d.name,d.subject,d.importName,d.examTime,d.archived?'已归档':'未归档'].join(' ').toLowerCase().includes(q))
  results.innerHTML=visible.map(entry).join('')||'暂无匹配试卷'
  sync()
 }
 search.oninput=draw
 results.onchange=e=>{
  if(!e.target.matches('.paperPick'))return
  picked[e.target.checked?'add':'delete'](e.target.value)
  sync()
 }
 all.onchange=()=>{
  for(const d of visible)picked[all.checked?'add':'delete'](d.id)
  draw()
 }
 $('#clearPicked').onclick=()=>{picked.clear();draw()}
 for(const action of ['batchRead','batchArchive','batchUndo']){
  $('#'+action).onclick=()=>batchDialog(action,lib.docs.filter(d=>picked.has(d.id)),draw)
 }
 draw()
}
function batchDialog(action,docs,draw){
 const read=action==='batchRead',archive=action==='batchArchive'
 const title=read?'批量识别阅读':archive?'批量归档':'批量取消归档'
 const modal=document.createElement('dialog')
 modal.className='reader'
 const hasPages=docs.some(d=>d.pages)
 modal.innerHTML='<div class="stack">'+head('files',title+' · '+docs.length+' 份')+
 '<details><summary>查看全部所选试卷</summary><ol class="batchList">'+docs.map(d=>'<li>'+esc(d.importName||d.name)+'</li>').join('')+'</ol></details>'+
 (read?'<label class="field">阅读方式<select id="batchMode"><option value="local">本地阅读 · 不调用模型</option><option value="text">模型阅读 · 发送正文摘录和题干</option>'+(hasPages?'<option value="vision">模型识图 · 有原页发图片，其余发正文</option>':'')+'</select></label><div id="batchCalls"></div><small>逐卷更新科目、考试时间、考点和摘要并归档。纯扫描卷需要识图。使用模型可能产生费用。</small>':
 '<p>仅更改归档状态，保留原件、标签和阅读结果。'+(archive?'原卷会加入学科统计。':'原卷将移出学科统计。')+'</p>')+
 '<div role="status" id="batchProgress"></div><div class="batchList" id="batchErrors"></div><div class="row"><button id="batchCancel">取消</button><button id="batchRun" class="primary">'+(read?'开始阅读并归档':title)+'</button></div></div>'
 document.body.append(modal)
 modal.onclose=()=>modal.remove()
 modal.showModal()
 const mode=$('#batchMode'),run=$('#batchRun'),cancel=$('#batchCancel'),progress=$('#batchProgress')
 if(mode)bindReadingMode(mode,$('#batchCalls'),'batch')
 cancel.onclick=()=>modal.close()
 run.onclick=async()=>{
  const choices=calls('batch'),method=mode?.value
  let stop=false,done=0,failed=0
  busy=true
  modal.oncancel=e=>e.preventDefault()
  for(const el of modal.querySelectorAll('select,textarea'))el.disabled=true
  run.hidden=true
  cancel.textContent='当前卷完成后停止'
  cancel.onclick=()=>{stop=true;cancel.disabled=true}
  const error=msg=>$('#batchErrors').insertAdjacentHTML('beforeend','<div class="warn">'+esc(msg)+'</div>')
  try{
   for(const d of docs){
    if(stop)break
    progress.textContent='处理中 '+(done+failed+1)+' / '+docs.length+' · '+(d.importName||d.name)
    try{
     const result=await api(read?'read':'metadata',read?{id:d.id,ai:method!=='local',vision:method==='vision'&&!!d.pages,calls:choices}:{id:d.id,archived:archive})
     for(const key of ['subject','archived','examTime','name','year','readonly'])d[key]=result[key]
     d.count=result.questions.length
     picked.delete(d.id)
     done++
    }catch(e){failed++;error((d.importName||d.name)+' · '+e.message)}
   }
   try{lib=await api('library')}catch(e){error('列表刷新失败，请重新打开试卷库。')}
   draw()
  }finally{
   busy=false
   progress.textContent='成功 '+done+' 份 · 失败 '+failed+' 份 · 未处理 '+(docs.length-done-failed)+' 份'
   modal.oncancel=null
   cancel.disabled=false
   cancel.textContent='完成'
   cancel.onclick=()=>modal.close()
  }
 }
}
