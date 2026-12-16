async function openDoc(id){
 doc=await api('papers/'+id)
 doc.opts={...fresh(),preset:'simple',calcLayout:'flow',continuous:false,...doc.opts,rules:{...simpleRules(),...doc.opts.rules}}
 dirty=false;page=1;zoom=100;tab=doc.pages||doc.importName?'edit':'preview';frame('review');review()
}
function review(){
 if(doc.readonly)return originalView()
 V.innerHTML=lead(doc.demo?'示例卷校对':doc.importName||doc.mode||'试卷校对',(doc.pages?doc.pages+' 页 · ':'')+doc.questions.length+' 道题 · '+doc.marks.length+' 处需核对',
 '<div class="row">'+btn('save','save','保存','')+btn('tex','file-code-2',(hasPhotos()||doc.opts.preset==='skill')?'源码包':'LaTeX','').replace('<button ','<button id="exportTex" ')+btn('pdf','download','编译与导出 PDF','primary')+btn('print','eye','浏览器打印','link')+'</div>')+
 '<div class="between wrap">'+labels(doc)+readerButtons(doc)+'</div><p>'+esc(doc.style)+'</p>'+
 (doc.demo?'<div class="warn">离线示例 · 使用预置识别结果，不计入知识库。</div><br>':'')+
 (doc.warnings||[]).map(x=>'<div class="warn">'+esc(x)+'</div>').join('')+
 `<div class="review"><div class="box sticky stack">
 <div class="between">${head('images','原图核对')}<div class="row">${btn('shrink','zoom-out')}${btn('zoom','zoom-in')}${btn('prev','chevron-left')}<span id="page"></span>${btn('next','chevron-right')}</div></div>
 <div class="canvas"><div class="photo"></div></div><div id="notes"></div></div>
 <div class="box stack"><div class="tabs" id="tabs"></div><div id="panel" class="stack"></div></div></div>
 <div style="margin-top:20px">${btn('delete','trash-2','删除试卷','danger')}</div>`
 if(doc.pages)photo()
 else{
  $('.sticky').innerHTML=head('library','资料来源')+(doc.sources||[]).map(x=>'<div class="badge">'+esc(x.name)+'</div>').join('')+'<p>'+(doc.importName?'已导入 '+esc(doc.importName)+'，可逐题编辑、粘贴图片和补录图表。':doc.demo?'示例展示矩形电阻、斜面受力图、实验数据表和分步得分点。':'本份内容独立保存，不计入原卷统计。')+'</p><div id="diagramSummary"></div>'
  $('.review').classList.add('generated')
 }
 panel()
}
function photo(){
 $('#page').textContent=page+' / '+doc.pages
 let p=$('.photo');p.style.width=zoom+'%'
 p.innerHTML='<img alt="试卷原图">'
 $('#notes').innerHTML=''
 doc.marks.forEach((m,i)=>{
  if(+m.page!==page)return
  let [x,y,u,v]=m.box.map(Number)
  p.insertAdjacentHTML('beforeend',`<button data-act="mark" data-id="${i}" class="mark" title="${esc(m.note)}" style="left:${x/10}%;top:${y/10}%;width:${Math.max(2,(u-x)/10)}%;height:${Math.max(2,(v-y)/10)}%"></button>`)
  $('#notes').innerHTML+=`<div class="between warn">${esc(m.note)} ${doc.readonly?'':btn('resolve','check','已核对','link',i)}</div>`
 })
 if(!$('#notes').innerHTML)$('#notes').innerHTML='<small>本图暂无圈选，仍请核对题干与公式。</small>'
 const pic=$('.photo img')
 api('image/'+doc.id+'/'+page,null,true).then(blob=>{if(pic.isConnected){pic.src=URL.createObjectURL(blob);pic.onload=()=>URL.revokeObjectURL(pic.src)}}).catch(e=>toast(e.message))
}
function panel(){
 if($('#exportTex'))$('#exportTex').lastChild.textContent=(hasPhotos()||doc.opts.preset==='skill')?'源码包':'LaTeX'
 $('#tabs').innerHTML=['逐题校对','排版','预览','源码'].map((t,i)=>{let a=['edit','layout','preview','source'][i];return btn('tab','',t,a===tab?'active':'',a)}).join('')
 let el=$('#panel')
 if(tab==='edit'){
 el.innerHTML=`<div class="fields">${field('科目','subject',doc.subject)}${field('标题','title',doc.title)}</div>
 <details><summary>命题风格</summary><textarea id="style">${esc(doc.style)}</textarea></details>
 <small>数学公式用 $…$，独立公式用 $$…$$。原卷保存后同步至知识库。</small>`+
 doc.questions.map((q,i)=>`<div class="stack question" id="q${i}">
 <div class="between"><div class="row"><b>第 ${i+1} 题</b><select data-q="${i}" data-key="type">${options(types,q.type)}</select></div>
 <div>${doc.pages?btn('locate','','图 '+q.page,'link',q.page):esc(q.source||'')}${btn('delq','trash-2','','icon',i)}</div></div>
 ${['text','answer','analysis','score'].map((k,j)=>`<label class="field">${['题干与选项','答案','解析','建议得分点'][j]}<textarea data-q="${i}" data-key="${k}" rows="${j?2:4}">${esc(q[k])}</textarea></label>`).join('')}
 ${figureEditor(q,i)}
 <div class="fields">${['point','method'].map((k,j)=>`<label>${['知识点','考查方式'][j]}<input data-q="${i}" data-key="${k}" value="${esc(q[k])}"></label>`).join('')}</div></div>`).join('')+btn('newq','plus','补录题目','')
 }else if(tab==='layout')el.innerHTML='<div id="layout">'+layout(doc.opts)+'</div><small>勾选答案或解析会显示已有内容。若识别时未生成，可使用下方模型重新生成。</small>'+callFields('solve',[2])+btn('solveAgain','sparkles','生成勾选的答案与解析','primary')
 else if(tab==='preview'){
 let name=(doc.opts.format||'{标题}').replaceAll('{科目}',doc.subject).replaceAll('{题数}',doc.questions.length).replaceAll('{日期}',doc.date).replaceAll('{标题}',doc.title)
 el.innerHTML='<small>快速预览仅供编辑参考。点击「编译与导出 PDF」查看编译后的实际分页、选项与图表。</small><div class="scroll"><div id="sheet"></div></div>'
 const sheet=$('#sheet')
 renderPaper(sheet,{...doc,name})
 reportFigures()
 api('preflight',doc).then(x=>{if(sheet.isConnected){renderPaper(sheet,{...x,name});reportFigures(x);showMetrics(x)}}).catch(e=>toast(e.message))
 }else{
 el.innerHTML='<small>由当前题目生成 · 请在逐题校对中修改</small><textarea readonly rows="24"></textarea>'
 const target=el.querySelector('textarea')
 saveDoc().then(()=>api('tex/'+doc.id,null,true)).then(b=>b.text()).then(t=>target.value=t).catch(e=>toast(e.message))
 }
}
async function saveDoc(){
 if($('.invalid'))throw Error('请先修正图表 JSON 格式')
 if(dirty){
 let snapshot=JSON.stringify(doc)
 let updated=await api('save',doc)
 if(JSON.stringify(doc)===snapshot){doc=updated;dirty=false}
 }
}
async function printPaper(current){
 let p=document.createElement('div')
 p.id='sheet';p.className='printing'
 renderPaper(p,current);document.body.append(p)
 let old=document.title
 try{
  document.title=current.name
  await Promise.all([...p.querySelectorAll('img')].map(img=>img.decode()))
  await document.fonts.ready
  window.print()
 }finally{p.remove();document.title=old}
}
function change(e){
 let t=e.target,d=t.dataset,o=screen==='review'?doc.opts:screen==='generate'?genOpts:screen==='intake'?importOpts:opts
 if(setAdvanced(t)||t.closest(".callfield"))return
 if(d.size||d.caption){
  const [i,j]=(d.size||d.caption).split('-')
  const f=doc.questions[i].figures[j]
  if(d.size){f.width=Math.max(20,Math.min(155,Math.round(+t.value)));t.closest('.figbox').querySelector('img').style.width=f.width+'mm'}
  else f.caption=t.value
  dirty=true;return
 }
 if(screen==='review'&&!t.readOnly)dirty=true
 if(t.id==='preset'){applyPreset(o,presetIds[t.selectedIndex]);$('#layout').innerHTML=layout(o);return}
 if(d.meta)o[d.meta]=t.value
 if(d.mark!==undefined)(o.marks??={})[types[+d.mark]]=t.value
 if(t.id==='depth')o.depth=t.value
 if(t.id==='figureGap')o.figureGap=Math.max(0,Math.min(40,Math.round(+t.value)))
 if(d.fig!==undefined){
  const f=doc.questions[+d.fig].figures[+d.index]
  if(t.tagName==='TEXTAREA'){
   try{let v=JSON.parse(t.value);if(!Array.isArray(v))throw Error();f[f.kind==='表格'?'rows':'items']=v;t.setCustomValidity('');t.classList.remove('invalid')}
   catch{t.setCustomValidity('请核对图表数组');t.classList.add('invalid')}
  }else if(t.value==='')delete f.gap
  else f.gap=Math.min(40,Math.max(0,Math.round(+t.value)))
 }
 if(d.opt)o[d.opt]=t.checked
 if(d.gap!==undefined)o.rules[types[d.gap]].gap=Math.max(0,Math.min(200,Number(t.value)||0))
 if(t.id==='calcLayout'){
  o.calcLayout=t.value;o.rules['解答题'].solo=t.value==='solo'
  $('#layout').innerHTML=layout(o);return
 }
 if(d.solo!==undefined){if(+d.solo===2&&$('#calcLayout'))$('#calcLayout').value=o.calcLayout=t.checked?'solo':'flow';o.rules[types[d.solo]].solo=t.checked;$('[data-gap="'+d.solo+'"]').disabled=t.checked}
 if(t.id==='naming'||t.id==='fmt'){$('#fmtBox').hidden=$('#naming').value==='auto';o.format=$('#fmtBox').hidden?'':$('#fmt').value}
 if(d.q!==undefined)doc.questions[d.q][d.key]=t.value
 if(['subject','title','style'].includes(t.id))doc[t.id]=t.value
}
V.addEventListener('input',change)
window.onbeforeunload=e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}}
async function go(k){
 if(dirty)await saveDoc()
 lib=await api('library')
 ;({home,intake,generate:generatePage,history:historyPage,settings,library,agent})[k]()
}
async function act(a,id,b){
 let i=+id
 if(a==='readPaper'||a==='editTags')return reader(id,a==='editTags')
 if(a==='original')return downloadSource()
 if(nav[a])return go(a)
 if(['importNow','addDocs','removeDoc','clearDocs','crop','recrop','insertPic','applyCrop','closeCrop','pickPic'].includes(a))return intakeAction(a,id)
 if(a==='pickTex')return pickTex()
 if(a==='pasteTex')return pasteTex()
 if(a==='pick')return $('#file').click()
 if(a==='start'||a==='demo')return start(a==='demo')
 if(a==='saveConfig'||a==='testConfig')return saveConfig(a==='testConfig')
 if(a==='open')return openDoc(id)
 if(a==='sub'){subject=id;return library()}
 if(a==='token'){await navigator.clipboard.writeText((await api('token')).token);return toast('访问令牌已复制')}
 if(a==='resetRules'){let o=screen==='review'?doc.opts:screen==='generate'?genOpts:screen==='intake'?importOpts:opts;if(o.preset==='skill')o.calcLayout='pair';o.rules=o.preset==='skill'?fresh().rules:(o.preset&&o.preset!=='simple')?Object.fromEntries(types.map((t,i)=>[t,{solo:i===2,gap:0}])):simpleRules();$('#layout').innerHTML=layout(o);if(screen==='review')dirty=true;return}
 if(['up','down','remove','clear'].includes(a)){
 if(a==='clear'){files.forEach(f=>URL.revokeObjectURL(f.url));files=[]}
 else if(a==='remove'){URL.revokeObjectURL(files[i].url);files.splice(i,1)}
 else {let j=i+(a==='up'?-1:1);if(files[j])[files[j],files[i]]=[files[i],files[j]]}
 return upload()
 }
 if(a==='remeasure'){reportFigures();return showMetrics(doc,true)}
 if(a==='tab'){if($('.invalid'))throw Error('请先修正图表 JSON 格式');tab=id;return panel()}
 if(['addModel','editModel','closeDialog','dropModel','genMode','build','toggleDocs','physics','solveAgain'].includes(a))return advanced(a,i,id)
 if(a==='checkFigures'){if($('.invalid'))throw Error('请先修正图表 JSON 格式');const x=await api('preflight',doc);doc=x;panel();toast(x.checks.length?'图表检查完成，请查看提示':'检查完成，未发现明显冲突');return}
 if(a==='addFigure'){const k=$('#kind'+i).value;let f=k==='表格'?{kind:k,rows:[['项目','数值'],['A','1']]}:{kind:k,w:100,h:52,items:k==='电路图'?[['wire',10,26,35,26],['resistor',35,26,65,26],['wire',65,26,90,26],['label',50,18,'R']]:[['line',10,36,90,36],['rect',30,16,60,36],['arrow',60,26,84,26],['label',75,20,'F']]};(doc.questions[i].figures??=[]).push(f);dirty=true;doc=await api('preflight',doc);panel();return}
 if(a==='removeFigure'){let [k,j]=id.split('-');if(confirm('删除该图表？')){doc.questions[k].figures.splice(j,1);dirty=true;panel()}return}
 if(a==='newq'){dirty=true;doc.questions.push({page,type:'其他',text:'',answer:'',analysis:'',method:'',point:''});panel();return $('#q'+(doc.questions.length-1)).scrollIntoView()}
 if(a==='delq'){if(doc.questions.length===1)return toast('至少保留一道题目');if(confirm('删除此题？')){doc.questions.splice(i,1);dirty=true;review()}return}
 if(a==='mark'){return toast(doc.marks[i].note)}
 if(a==='resolve'){doc.marks.splice(i,1);dirty=true;return review()}
 if(['prev','next','locate','zoom','shrink'].includes(a)){
 if(a==='prev'||a==='next')page=Math.max(1,Math.min(doc.pages,page+(a==='prev'?-1:1)))
 if(a==='locate')page=i
 if(a==='zoom'||a==='shrink')zoom=Math.max(75,Math.min(300,zoom+(a==='zoom'?25:-25)))
 return photo()
 }
 if(a==='delete'&&confirm('删除本卷、关联图片和知识库记录？此操作不可撤销。')){await api('delete',{id:doc.id});dirty=false;return go('history')}
 if(a==='save'){await saveDoc();return toast('已保存到本机')}
 if(a==='print'){await saveDoc();return printPaper(doc)}
 if(a==='pdf'||a==='tex'){
 b.disabled=true
 try{
  await saveDoc()
  const current=doc
  if(a==='pdf')return await proofDialog(current)
  if(doc.questions.some(q=>q.figures?.some(f=>!['表格','原图'].includes(f.kind)))){
   toast('正在检查 TikZ 标注与图线…')
   let m=await measureDoc(doc)
   const issues=[...(doc.checks||[]).filter(t=>!t.includes('已避让')), ...m.notes]
   if(issues.length&&!confirm(issues.slice(0,6).join('\n')+'\n仍要继续导出？'))return
  }

  const packed=hasPhotos()||current.opts.preset==='skill'
  let url=URL.createObjectURL(await api((packed?'bundle':a)+'/'+current.id,null,true)),link=document.createElement('a')
  link.href=url;link.download=current.name+'.'+(packed?'zip':a);link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast('已生成 '+a.toUpperCase())
 }catch(e){
  if(a==='pdf'&&confirm('后台导出失败。'+e.message+'。打开打印预览并选择“另存为 PDF”？'))return printPaper(doc)
  throw e
 }finally{b.disabled=false}
 }
}
document.onclick=async e=>{
 let b=e.target.closest('[data-act]')
 if(!b||busy)return
 try{await act(b.dataset.act,b.dataset.id,b)}catch(e){toast(e.message)}
}
$('.brand b').innerHTML=icon('scan-line')
api('settings').then(c=>{config=c;return go('home')}).catch(e=>toast(e.message))


async function proofDialog(current){
 const dialog=document.createElement('dialog')
 dialog.className='proof'
 dialog.innerHTML='<div class="between wrap proofTop"><strong>PDF 校样</strong><div class="row wrap"><button id="proofBack">返回校对</button></div></div><div id="proofInfo" role="status"></div><div id="proofBody"></div>'
 document.body.append(dialog)
 dialog.onclose=()=>dialog.remove()
 dialog.showModal()
 const info=dialog.querySelector('#proofInfo'),body=dialog.querySelector('#proofBody')
 const close=dialog.querySelector('#proofBack')
 close.onclick=()=>dialog.close()
 info.textContent=current.opts.pdfEngine==='browser'?'正在生成浏览器打印稿…':'正在编译 LaTeX、核对页码并逐页渲染…'
 const metric=current.questions.some(q=>q.figures?.some(f=>!['表格','原图'].includes(f.kind)))?measureDoc(current):Promise.resolve({notes:[]})
 try{
  const [data,m]=await Promise.all([api('proof/'+current.id),metric])
  if(!dialog.open)return
  const notes=[...new Set([...data.warnings,...m.notes])].filter(t=>!t.includes('已避让'))
  dialog.querySelector('strong').textContent=data.engine+' · 共 '+data.pages.length+' 页'
  info.innerHTML=notes.length?'<details open><summary>请核对 '+notes.length+' 项</summary>'+notes.map(n=>'<div>'+esc(n)+'</div>').join('')+'</details>':'自动检查未发现异常，请逐页核对公式、图表和分页。'
  close.insertAdjacentHTML('beforebegin','<button id="proofPrev">上一页</button><span id="proofNum"></span><button id="proofNext">下一页</button><button id="proofZoom">放大</button><button id="saveProof" class="primary">下载 PDF</button>')
  const img=new Image()
  body.append(img)
  let pageIndex=0
  function show(i){
   pageIndex=i
   img.src='data:image/jpeg;base64,'+data.pages[i]
   img.alt='校样第 '+(i+1)+' 页'
   $('#proofNum').textContent=(i+1)+' / '+data.pages.length
   $('#proofPrev').disabled=!i
   $('#proofNext').disabled=i===data.pages.length-1
   body.scrollTo(0,0)
  }
  $('#proofPrev').onclick=()=>show(pageIndex-1)
  $('#proofNext').onclick=()=>show(pageIndex+1)
  $('#proofZoom').onclick=e=>e.target.textContent=body.classList.toggle('full')?'适应整页':'放大'
  $('#saveProof').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.pdf),c=>c.charCodeAt(0))],{type:'application/pdf'}))
   a.download=current.name+'.pdf';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  show(0)
 }catch(e){
  info.textContent=e.message+' 可返回排版修改公式或选择浏览器兼容模式。'
  body.innerHTML='<button id="proofFallback">使用浏览器打印</button>'
  body.querySelector('button').onclick=()=>{dialog.close();printPaper(current)}
 }
}
