let imports=[],importOpts=fresh(),cropState=null
const supported=/\.(tex|latex|ltx|pdf|docx?|zip|md|txt)$/i
function intake(){
 frame('intake')
 V.innerHTML=lead('导入过往试卷','每个文件保存为一份独立试卷，按科目归入知识库。',btn('history','history','查看试卷库',''))+`
 <div class="grid"><div class="stack">
 <div class="box stack"><div class="between">${head('files','试卷文件')}${btn('addDocs','plus','添加文件','link')}</div>
 <input type="file" hidden multiple id="docInput">
 <div id="queue"></div>
 <div class="row wrap">${btn('pickTex','file-code-2','导入 .tex 文件','')}${btn('pasteTex','pen-line','粘贴 LaTeX 源码','link')}</div></div>
 <div class="box stack">${head('settings-2','导入方式')}
 <div class="fields"><label>处理方式<select id="importMode"><option value="local">本地提取 · 不调用模型</option><option value="ai">智能整理 · 识别题目与考点</option></select></label>
 ${field('统一科目（可选）','importSubject','','text','留空自动判断')}</div>
 <div id="importAI" hidden>${callFields('intake',[0,1,2])+moreCalls('intake','verify',0,'二次复核图表')}
 <label><input type="checkbox" id="importVerify">可视页面二次复核图表（额外调用模型）</label></div>
 <label><input id="wordConvert" type="checkbox" checked>用本机 Word 或 LibreOffice 保留 Word 页面布局</label>
 <p id="importHint" class="small"></p>
 <small>带外部配图的 TeX 可与图片打包成 ZIP，主文件命名为 main.tex。只打开来源可信的 Word 文件，关闭布局转换可直接提取正文。</small></div></div>
 <div class="box stack">${btn('importNow','folder-open','开始导入','primary big')}
 <div id="layout">${layout(importOpts)}</div>
 <small>以上排版与解题设置仅适用于扫描版 PDF。其他文档按原件只读保存。</small></div></div>`
 $('#docInput').onchange=e=>{queueDocs(e.target.files);e.target.value=''}
 $('#importMode').onchange=()=>{
  let ai=$('#importMode').value==='ai'
  $('#importAI').hidden=!ai
  $('#importHint').textContent=ai?'文字版原件仅发送正文摘录和题干给总结模型。纯扫描 PDF 发送页面给识图模型，按选项总结和解题。':'本地提取科目、日期和考点。扫描件可稍后在试卷库中选择识图模型。'
 }
 $('#importMode').onchange();showQueue()
}
function showQueue(){
 $('#queue').innerHTML=imports.length?'<div class="files">'+imports.map((r,i)=>`<div class="entry">${icon('file-text')}<div class="grow"><div class="truncate">${esc(r.file.name)}</div><small class="${r.failed?'danger':''}">${esc(r.status||'等待导入')} · ${(r.file.size/1048576).toFixed(2)} MB</small></div>${r.id?btn('open','eye','查看','link',r.id):''}${btn('removeDoc','x','','icon',i)}</div>`).join('')+'</div>'+btn('clearDocs','','清空列表','link small'):`<div class="drop" data-act="addDocs"><img src="cover.svg"><h3>拖入试卷或点击选择</h3><p>PDF、TeX、DOC、DOCX、ZIP、TXT、MD</p>${btn('addDocs','plus','选择文件','primary')}</div>`
}
function queueDocs(list){
 for(let file of list){
  if(!supported.test(file.name)||file.size>178*1048576){toast('请检查格式，单个文件上限为 178 MB');continue}
  const prior=imports.find(r=>r.file.name===file.name&&r.file.size===file.size&&r.file.lastModified===file.lastModified)
  if(prior?.id)imports.splice(imports.indexOf(prior),1)
  if(!prior||prior.id)imports.push({file})
 }
 showQueue()
}
async function runImports(){
 const pending=imports.filter(r=>!r.id)
 if(!pending.length)return toast('请先添加新的文件')
 const ai=$('#importMode').value==='ai',choices=ai?calls('intake'):{},modelId=choices[0]?.modelId
 const options={...structuredClone(importOpts),verifyFigures:ai&&$('#importVerify').checked}
 const common={ai,subject:$('#importSubject').value,convert:$('#wordConvert').checked}
 busy=true
 const inputs=[...V.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')]
 inputs.forEach(t=>t.disabled=true)
 try{
  for(let r of pending){
   try{
    r.status='正在读取';r.failed=false;showQueue()
    let {id}=await api('jobs',{modelId,calls:choices,opts:options,document:{...common,name:r.file.name,data:await to64(r)}})
    for(;;){
     let state=await api('jobs/'+id)
     if(state.state==='error')throw Error(state.error)
     if(state.state==='done'){
      r.id=id
      const d=await api('papers/'+id)
      r.status=[d.subject,d.examTime||'考试时间待核',d.archived?'已归档':'未归档'].join(' · ')
      break
     }
     r.status=state.step;showQueue();await delay(650)
    }
   }catch(e){r.status=e.message;r.failed=true}
   showQueue()
  }
  if(pending.length===1&&pending[0].id&&/\.(?:tex|ltx|latex)$/i.test(pending[0].file.name)){
   await openDoc(pending[0].id);toast('TeX 已入库 · 共 '+doc.questions.length+' 题');return
  }
  toast('导入完成 · 成功 '+pending.filter(r=>r.id).length+' 份，失败 '+pending.filter(r=>r.failed).length+' 份')
 }finally{inputs.forEach(t=>t.disabled=false);busy=false}
}
const hasPhotos=()=>doc.questions.some(q=>q.figures?.some(f=>f.kind==='原图'))
function photoCard(f,i,j,a){
 const holder=document.createElement('div')
 drawFigure(holder,f)
 return `<div class="stack figbox"><div class="between"><b>原图截图 · ${j+1}</b><div>${doc.pages?btn('recrop','scan-line','重新框选','link',i+'-'+j):''}${btn('removeFigure','trash-2','','icon',i+'-'+j)}</div></div>
 <div class="diagram">${holder.innerHTML}</div>
 <div class="fields"><label>宽度 (mm)<input data-size="${i}-${j}" type="number" min="20" max="155" value="${Number(f.width)||85}"></label>
 <label>上下留白 (mm)<input type="number" min="0" max="40" ${a} value="${esc(f.gap??'')}" placeholder="跟随全卷"></label></div>
 <label class="field">图中条件（供解题模型参考）<input data-caption="${i}-${j}" value="${esc(f.caption||'')}"></label></div>`
}
function photoControls(i){
 return '<div class="row wrap">'+(doc.pages?btn('crop','scan-line','从原页截图','',i):'')+btn('insertPic','file-image','插入图片 / 粘贴','link',i)+'</div>'
}
function attachPhoto(i,j,f){
 f.render={photo:true,notes:[]}
 const figs=doc.questions[i].figures??=[]
 if(j===undefined)figs.push(f)
 else figs[j]={...f,gap:figs[j].gap,width:figs[j].width,caption:figs[j].caption}
 dirty=true;panel()
 $('#q'+i).scrollIntoView({block:'start'})

 toast('配图已加入第 '+(i+1)+' 题，请保存')
}
async function openCrop(i,j,fromFile=false){
 if($('.invalid'))throw Error('请先修正图表 JSON 格式')
 const modal=document.createElement('dialog')
 modal.id='cropModal';document.body.append(modal)
 const at=doc.questions[i].figures?.[j]?.cropPage||doc.questions[i].page||page||1
 modal.innerHTML=`<div class="stack"><div class="between">${head('scan-line','第 '+(i+1)+' 题 · '+(fromFile?'插入图片':'框选原图'))}${btn('closeCrop','x')}</div>
 ${fromFile?'<div class="drop" id="pasteArea" data-act="pickPic"><h3>按 Ctrl+V 粘贴截图</h3><p>或点击选择本机图片</p><input id="insertFile" type="file" accept="image/jpeg,image/png,image/webp" hidden></div>':
 `<div class="between wrap"><span class="muted">拖动鼠标框选，重新拖动可修改范围。</span><select id="cropPage" style="width:115px">${Array.from({length:doc.pages},(_,n)=>'<option value="'+(n+1)+'" '+(at===n+1?'selected':'')+'>第 '+(n+1)+' 页</option>').join('')}</select></div>
 <div class="cropScroll"><div id="cropSurface"><img draggable="false" id="cropImg"><div hidden id="cropBox"></div></div></div>
 <div class="between"><small id="cropTip">保留刻度、单位及必要的图注。</small>${btn('applyCrop','check','插入选区','primary')}</div>`}
 <div id="cropError" class="danger"></div></div>`
 modal.onclose=()=>{modal.remove();cropState=null}
 cropState={i,j,modal}
 modal.showModal()
 if(fromFile){
  $('#insertFile').onchange=e=>insertFile(e.target.files[0])
  return
 }
 const select=$('#cropPage'),pic=$('#cropImg'),box=$('#cropBox'),surface=$('#cropSurface')
 async function load(){
  const n=+select.value
  cropState.box=null;box.hidden=true;pic.removeAttribute('src')
  const blob=await api('image/'+doc.id+'/'+n,null,true)
  if(pic.isConnected&&n===+select.value){pic.src=URL.createObjectURL(blob);pic.onload=()=>URL.revokeObjectURL(pic.src)}
 }
 select.onchange=()=>load().catch(e=>$('#cropError').textContent=e.message)
 const xy=e=>{let r=pic.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(v=>Math.round(Math.max(0,Math.min(1,v))*1000))}
 let begin=null
 surface.onpointerdown=e=>{if(!pic.naturalWidth)return;e.preventDefault();surface.setPointerCapture(e.pointerId);begin=xy(e);box.hidden=true;cropState.box=null}
 function move(e){
  if(!begin)return
  let [x,y]=begin,[u,v]=xy(e),a=Math.min(x,u),b=Math.min(y,v),w=Math.abs(u-x),h=Math.abs(v-y)
  box.hidden=false;box.style.cssText='left:'+a/10+'%;top:'+b/10+'%;width:'+w/10+'%;height:'+h/10+'%'
  cropState.box=[a,b,a+w,b+h]
  $('#cropTip').textContent=Math.round(w*pic.naturalWidth/1000)+' × '+Math.round(h*pic.naturalHeight/1000)+' px'
 }
 surface.onpointermove=move;surface.onpointerup=e=>{move(e);begin=null}
 await load()
}
async function insertFile(file){
 if(!file||!cropState)return
 const {i,j,modal}=cropState
 try{
  if(file.size>25*1048576)throw Error('单张配图请控制在 25 MB 内')
  const f=await api('crop',{data:await to64({file})})
  if(modal.open){modal.close();attachPhoto(i,j,f)}
 }catch(e){if(modal.open)$('#cropError').textContent=e.message}
}
async function intakeAction(a,id){
 let [i,j]=id.split('-').map(Number)
 if(a==='addDocs')$('#docInput').click()
 if(a==='removeDoc'){imports.splice(i,1);showQueue()}
 if(a==='clearDocs'){imports=[];showQueue()}
 if(a==='importNow')return runImports()
 if(a==='crop'||a==='recrop'||a==='insertPic')return openCrop(i,j,a==='insertPic')
 if(a==='closeCrop')cropState.modal.close()
 if(a==='pickPic'&&$('#insertFile'))$('#insertFile').click()
 if(a==='applyCrop'){
  let {i,j,modal,box}=cropState
  try{
   if(!box)throw Error('请先在原图上拖动框选')
   let cropPage=+$('#cropPage').value
   let f=await api('crop',{id:doc.id,page:cropPage,box});f.cropPage=cropPage
   if(modal.open){modal.close();attachPhoto(i,j,f)}
  }catch(e){if(modal.open)$('#cropError').textContent=e.message}
 }
}


function pickTex(){
 const input=document.createElement('input')
 input.type='file';input.multiple=true
 input.onchange=()=>routeFiles(input.files)
 input.click()
}
function pasteTex(){
 const modal=document.createElement('dialog')
 document.body.append(modal)
 modal.innerHTML='<form class="stack" method="dialog"><div class="between">'+head('file-code-2','粘贴 LaTeX 源码')+'<button value="cancel" formnovalidate>取消</button></div><label class="field">文件名<input id="texFilename" placeholder="例如：高一数学月考.tex"></label><textarea spellcheck="false" required rows="13" placeholder="粘贴完整 .tex 文档或题目片段"></textarea><button class="primary" value="add">加入导入列表</button></form>'
 modal.onclose=()=>{
  const value=modal.querySelector('textarea').value
  const file=modal.querySelector('#texFilename').value.trim()||'粘贴的试卷'
  modal.remove()
  if(modal.returnValue==='add'&&value.trim())routeFiles([new File([value],/\.(tex|ltx|latex)$/i.test(file)?file:file+'.tex',{type:'application/x-tex'})])
 }
 modal.showModal()
 modal.querySelector('textarea').focus()
}
