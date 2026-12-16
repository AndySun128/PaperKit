let draft,editing=-1,genOpts=fresh(),generationType='模拟测试题'
function modelSelect(id,v,models=config.models,defaultText=''){
 return `<select id="${id}">${defaultText?'<option value="">'+esc(defaultText)+'</option>':''}${models.map(m=>`<option value="${esc(m.id)}" ${v===m.id?'selected':''}>${esc(m.label)} · ${esc(m.provider)}</option>`).join('')}</select>`
}
function settings(){
 frame('settings')
 draft=structuredClone(config);editing=-1;modelPanel()
}
function modelPanel(){
 let c=draft
 V.innerHTML=lead('模型配置','保存多个模型，按任务切换。密钥由 Windows 加密保存在本机。',btn('addModel','plus','添加模型','primary'))+`
 <div class="grid"><div class="box stack">
 <div class="between">${head('layers','我的模型')}<span class="badge">${c.models.length} 个配置</span></div>
 ${c.models.map((m,i)=>`<div class="modelrow"><div class="tile">${icon('cpu')}</div><div class="grow"><b>${esc(m.label)}</b>
 <div class="muted small">${esc(m.provider)} · ${esc(m.model)}</div><div class="row wrap">${['识图','总结','生成'].filter((_,j)=>m.id===c.pick[c.shared?0:j]).map(t=>'<span class="badge">'+t+'</span>').join('')}<small>${m.hasKey||m.key?'已设置密钥':m.url.startsWith('http:')?'本地服务':'未配置密钥'}</small></div></div>
 <div>${btn('editModel','pen-line','编辑','link',i)}${btn('dropModel','trash-2','','icon',i)}</div></div>`).join('')}
 <div class="warn">识图阶段需要支持图片输入的模型。模型名称可按账号权限修改。切换服务地址后请重新填写密钥。</div></div>
 <div class="box stack"><div class="between">${head('workflow','协作方式')}<label>分阶段<input id="multi" type="checkbox" class="switch" ${checked(!c.shared)}></label></div>
 ${['识图与转录','知识总结','内容生成与解题'].map((t,i)=>`<div ${i&&c.shared?'hidden':''}><label class="field">${c.shared?'默认模型':t}${modelSelect('pick'+i,c.pick[i],c.models)}</label></div>`).join('')}
 <label class="between">每批图片数<input type="number" id="batch" min="1" max="20" value="${c.batch}" style="width:78px"></label>
 <label class="field">连接测试附加提示词<textarea id="testPrompt" rows="2" placeholder="可选，保留测试返回格式"></textarea></label><hr>${btn('saveConfig','save','保存配置','primary')}${btn('testConfig','workflow','保存并测试连接','')}
 <small>测试会发送数字测试图及分阶段文本请求，可能产生费用。</small><div id="checks" class="stack"></div></div></div>
 <dialog id="modelDialog"></dialog>`
}
function editModel(i){
 editing=i
 let r=draft.models[i]||{provider:'OpenAI',label:'',model:providers.OpenAI[1],url:providers.OpenAI[0]}
 let modal=$('#modelDialog')
 modal.innerHTML=`<form class="stack" id="modelForm"><div class="between">${head('cpu',i<0?'添加模型':'编辑模型')}${btn('closeDialog','x')}</div>
 ${field('显示名称','alias',r.label,'text','例如：物理识图')}
 <div class="fields"><label>服务商<select id="provider">${options(Object.keys(providers),r.provider)}</select></label>${field('模型 ID','modelId',r.model)}</div>
 ${field('API Base URL','baseUrl',r.url)}
 ${field('API Key','apiKey',r.key||'','password',r.hasKey?'已保存，留空沿用':'本机 HTTP 可留空')}
 ${r.hasKey?'<label><input type="checkbox" id="clearKey">清除原密钥</label>':''}
 <button type="submit" class="primary">保存模型</button></form>`
 $('#modelForm button[data-act]').type='button'
 $('#provider').onchange=e=>{let [u,m]=providers[e.target.value];$('#baseUrl').value=u;$('#modelId').value=m;$('#apiKey').value=''}
 $('#modelForm').onsubmit=async e=>{
  e.preventDefault()
  let id=r.id||crypto.randomUUID(),model=$('#modelId').value.trim()
  let item={id,label:$('#alias').value.trim()||model,provider:$('#provider').value,model,url:$('#baseUrl').value,key:$('#apiKey').value,clear:!!$('#clearKey')?.checked}
  let c=structuredClone(draft)
  if(i<0)c.models.push(item);else c.models[i]=item
  try{config=await api('settings',c);modal.close();settings();toast('模型已保存')}catch(e){let msg=document.createElement('div');msg.className='warn';msg.textContent=e.message;$('#modelForm').append(msg)}
 }
 modal.showModal()
}
async function saveConfig(test=false){
 const prompt=$('#testPrompt')?.value||''
 config=await api('settings',draft)
 settings()
 if(!test)return toast('阶段配置已保存')
 const container=$('#checks')
 for(let i of config.shared?[0]:[0,1,2]){
  let node=document.createElement('div');container.append(node)
  let role=['识图','总结','生成'][i];node.textContent=role+' · 测试中…'
  try{await api('check',{role:i,calls:{[i]:{prompt,modelId:config.pick[i]}}});node.textContent=role+' · 已通过';node.className='badge'}
  catch(e){node.className='warn';node.textContent=role+' · '+e.message}
 }
}
function generatePage(){
 frame('generate')
 let names=Object.keys(lib.stats)
 if(!names.includes(subject))subject=names[0]
 V.innerHTML=lead('知识库生成','从已入库的原始试卷选材。生成内容会保存到试卷库，独立于考点统计。',btn('physics','eye','预览物理图表样卷',''))
 if(!names.length){V.innerHTML+='<div class="box progress">'+head('library','还没有入库的原始试卷')+'<p>请先识别一份试卷，或先查看物理图表示例。</p>'+btn('home','plus','识别试卷','primary')+'</div>';return}
 let archive=generationType==='真题集锦'
 V.innerHTML+=`<div class="grid"><div class="stack">
 <div class="box stack">${head('sparkles','生成内容')}
 <div class="modes">${['知识点集锦','模拟测试题','真题集锦'].map((t,i)=>btn('genMode',['book-open','notebook-pen','files'][i],t,t===generationType?'selected':'',t)).join('')}</div>
 <p class="small">${archive?'按选中试卷和题号提取原题并注明来源，不虚构试题。请自行确认所选资料是真题。':generationType==='知识点集锦'?'根据考点整理概念、公式、易错点和自测题。':'根据历史题型、考点和出题风格编写新题。'}</p>
 <div class="fields"><label>科目<select id="genSubject">${options(names,subject)}</select></label>${field(archive?'最多收录题数':generationType==='知识点集锦'?'卡片数量':'题目数量','amount',archive?20:5,'number')}</div>
 ${field('资料标题','genTitle','','text',subject+' · '+generationType)}
 ${archive?'<label><input id="complete" type="checkbox">调用生成模型补齐缺失的答案、解析或得分点</label>'+callFields('extra',[2]):`<label class="field">生成模型${modelSelect('genModel',config.pick[config.shared?0:2])}</label>
 ${generationType==='模拟测试题'?'<label class="field">难度<select id="level">'+options(['基础','适中','提高','竞赛'],'适中')+'</select></label>':''}
 ${generationType==='模拟测试题'?'<label><input type="checkbox" id="planTypes">指定每种题型的数量</label><div id="typePlan" hidden><div class="fields">'+types.map((t,i)=>field(t,'numType'+i,[2,1,2,0][i],'number')).join('')+'</div><small>上方总题数随分项自动更新。每批生成后会核对题型。</small></div>':''}
 <label class="field">生成提示词<textarea rows="3" id="request" placeholder="可选要求，例如包含一道电路图和两道实验数据题"></textarea></label>${moreCalls('extra','solve',2,'生成配套答案与解析')}`}
 </div>
 <div class="box stack">${head('library','选取来源')}<div class="row wrap"><b>知识点</b><small>不选则包含全部</small></div>
 <div class="row wrap">${Object.entries(lib.stats[subject].points).map(([p,n])=>`<label class="chip"><input type="checkbox" name="point" value="${esc(p)}">${esc(p)} · ${n}</label>`).join('')}</div>
 <div class="between"><b>来源试卷</b>${btn('toggleDocs','check','全选 / 取消','link')}</div>
 ${lib.docs.filter(d=>d.archived&&!d.demo&&!d.mode&&d.subject===subject).map(d=>`<label><input type="checkbox" checked name="source" value="${d.id}"><span class="grow">${esc(d.name)}</span><small>${d.count} 题</small></label>`).join('')}
 </div></div>
 <div class="box stack"><div id="layout">${layout(genOpts)}</div>${btn('build','sparkles','生成'+generationType,'primary big')}<small>${archive?'原题汇编默认在本地完成。':'参考题目与风格将发送给所选生成模型。'}</small></div></div>`
 if($('#planTypes')){
  const refresh=()=>{
   const on=$('#planTypes').checked
   $('#typePlan').hidden=!on;$('#amount').disabled=on
   if(on)$('#amount').value=types.reduce((n,t,i)=>n+Number($('#numType'+i).value),0)
  }
  $('#planTypes').onchange=refresh
  $('#typePlan').oninput=refresh
 }
}
async function build(){
 let selected=n=>Array.from(document.querySelectorAll('[name='+n+']:checked'),e=>e.value)
 let x={calls:calls("extra"),mode:generationType,points:selected('point'),sources:selected('source'),count:+$('#amount').value,title:$('#genTitle').value,level:$('#level')?.value,request:$('#request')?.value,modelId:$('#genModel')?.value,complete:$('#complete')?.checked,opts:genOpts}
 if($('#planTypes')?.checked){
  x.typeCounts=Object.fromEntries(types.map((t,i)=>[t,Number($('#numType'+i).value)]))
  if(Object.values(x.typeCounts).some(v=>!Number.isInteger(v)||v<0))throw Error('各题型数量应为非负整数')
 }
 if(!x.sources.length)throw Error('请选择来源试卷')
 if(!Number.isInteger(x.count)||x.count<1||x.count>80)throw Error('数量范围为 1 至 80')
 busy=true
 let old=V.firstElementChild
 let progress=document.createElement('div');progress.className='box progress';progress.innerHTML=icon('loader-circle')+'<h2>读取资料</h2>';old.after(progress)
 try{
  let {id}=await api('jobs',x)
  for(;;){
   let s=await api('jobs/'+id)
   if(s.state==='done')return await openDoc(id)
   if(s.state==='error')throw Error(s.error)
   progress.querySelector('h2').textContent=s.step;await delay(700)
  }
 }finally{progress.remove();busy=false}
}
function setAdvanced(t){
 if(screen==='settings'){
  if(t.id==='multi'){draft.shared=!t.checked;modelPanel()}
  if(/^pick[012]$/.test(t.id)){draft.pick[+t.id.at(-1)]=t.value;modelPanel()}
  if(t.id==='batch')draft.batch=+t.value
  return true
 }
 if(t.id==='home0Model'){
  const m=config.models.find(m=>m.id===t.value)
  $('#providerHint').textContent='图片发送至 '+m.provider+' · '+(config.shared?'后续阶段可单独选择模型':'总结和生成沿用分阶段设置')
 }
 if(t.id==='genSubject'){subject=t.value;generatePage();return true}
 return false
}
async function advanced(a,i,id){
 if(a==='addModel')return editModel(-1)
 if(a==='editModel')return editModel(i)
 if(a==='closeDialog')return $('#modelDialog').close()
 if(a==='dropModel'){
  let key=draft.models[i].id
  if(draft.models.length===1||draft.pick.some((k,j)=>k===key&&(!draft.shared||!j)))throw Error('请先选择其他模型并保存，再删除当前模型')
  if(confirm('删除这个模型及其本地密钥？')){
   draft.models.splice(i,1);draft.pick=draft.pick.map(k=>k===key?draft.pick[0]:k);await saveConfig()
  }
 }
 if(a==='genMode'){generationType=id;generatePage()}
 if(a==='build')return build()
 if(a==='toggleDocs'){let boxes=[...document.querySelectorAll('[name=source]')],on=boxes.some(b=>!b.checked);boxes.forEach(b=>b.checked=on)}
 if(a==='physics')return start('physics')
 if(a==='solveAgain'){
  if(!doc.opts.answer&&!doc.opts.analysis&&!doc.opts.score)throw Error('请勾选答案、解析或得分点')
  if(!confirm('将当前试题和图表数据发送给生成模型，重新生成勾选的内容并替换对应字段？'))return
  await saveDoc();busy=true
  try{toast('正在生成，请稍候…');let x=await api('solve',{id:doc.id,calls:calls('solve')});doc.questions=x.questions;dirty=true;await saveDoc();tab='edit';panel();toast(x.warnings.join(' ')||'已重新生成并保存')}finally{busy=false}
 }
}
function figureEditor(q,i){
 const figs=q.figures||[]
 return figs.map((f,j)=>{
  let a='data-fig="'+i+'" data-index="'+j+'"'
  if(f.kind==='原图')return photoCard(f,i,j,a)
  let storage=document.createElement('div')
  drawFigure(storage,f)
  return '<div class="stack figbox"><div class="between"><b>'+esc(f.kind)+' · '+(j+1)+'</b>'+btn('removeFigure','trash-2','','icon',i+'-'+j)+'</div><div class="diagram">'+storage.innerHTML+'</div>'+
  (f.render?.notes||[]).map(n=>'<div class="warn">'+esc(n)+'</div>').join('')+
  '<label class="between">图表上下留白 (mm)<input style="width:95px" type="number" min="0" max="40" '+a+' value="'+esc(f.gap??'')+'" placeholder="跟随全卷"></label>'+
  '<details><summary>校对'+(f.kind==='表格'?'单元格':'坐标与标注')+'</summary><p class="small">'+(f.kind==='表格'?'每行对应一个数组，各列内容用双引号包裹。':'坐标以左上为原点，向右、向下为正，单位 mm。格式见使用说明。')+'</p><textarea rows="6" '+a+'>'+esc(JSON.stringify(f.rows||f.items||[]).replaceAll('],[','],\n['))+'</textarea></details>'+
  btn('checkFigures','scan-line','重绘并检查冲突','')+'</div>'
 }).join('')+photoControls(i)+'<details><summary class="muted">补录图表</summary><div class="row"><select class="grow" id="kind'+i+'">'+options(['物理示意图','电路图','表格'],'')+'</select>'+btn('addFigure','plus','添加模板','',i)+'</div></details>'
}
function reportFigures(d=doc){
 let target=$('#diagramSummary')
 if(!target){
  if(!$('#panel'))return
  target=document.createElement('div');target.id='diagramSummary';$('#panel').prepend(target)
 }
 const count=d.questions.reduce((n,q)=>n+(q.figures?.length||0),0)
 target.innerHTML=count?'<h3>图表检查 · '+count+' 幅</h3>'+((d.checks||[]).map(t=>'<div class="warn">'+esc(t)+'</div>').join('')||'<span class="badge">未发现明显位置冲突</span>')+'<p class="small">请对照原图核实电路连接、方向和数值。</p>':''
}

let metricVersion='',metricTask=null
async function measureDoc(d,force=false){
 const key=JSON.stringify([d.opts?.preset,d.opts?.side,d.questions.map(q=>[q.text.length,q.figures])])
 if(!force&&metricVersion===key&&metricTask)return metricTask
 metricVersion=key
 metricTask=api('measure',d).catch(e=>({count:0,notes:[e.message]}))
 return metricTask
}
async function showMetrics(d=doc,force=false){
 const target=$('#diagramSummary')
 if(!target||!d.questions.some(q=>q.figures?.some(f=>!['原图','表格'].includes(f.kind))))return
 let field=document.createElement('div');field.className='small'
 field.textContent='正在编译 TikZ 并实测标注位置…'
 target.append(field)
 const result=await measureDoc(d,force)
 if(!field.isConnected)return
 field.innerHTML=(result.count?'<span class="badge">TikZ 已实测 '+result.count+' 幅'+(result.notes.length?'':' · 未见标注冲突')+'</span>':'')+result.notes.map(t=>'<div class="warn">'+esc(t)+'</div>').join('')+btn('remeasure','refresh-cw','重新实测','link')
}
