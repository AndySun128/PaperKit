(()=>{
 const root=document.documentElement,media=matchMedia('(prefers-color-scheme: dark)')
 const colors={'松绿':'#087e6b','湖蓝':'#0369a1','靛蓝':'#4751cd','紫藤':'#8446bd','玫红':'#b42761','琥珀':'#b7560c','石墨':'#475569'}
 const modal=document.createElement('dialog')
 modal.id='themeDialog'
 modal.innerHTML='<div class="stack"><div class="between"><h2>外观与配色</h2><button id="themeDone">完成</button></div><div class="row">'+['跟随系统','浅色','深色'].map((v,i)=>'<button class="grow" data-mode="'+i+'">'+v+'</button>').join('')+'</div><b>主色调</b><div class="swatches">'+Object.entries(colors).map(([name,c])=>'<button data-color="'+c+'"><i style="background:'+c+'"></i>'+name+'</button>').join('')+'</div><label class="between">自定义颜色<input type="color" id="customTint"><code id="tintText"></code></label><small>颜色会自动调整明暗以保持文字清晰。试卷与 PDF 保持白纸黑字。</small><button class="link" id="resetTheme">恢复默认</button></div>'
 document.body.append(modal)
 let mode=0,color=colors.松绿
 try{const s=JSON.parse(localStorage.getItem('paperkit.theme'));if([0,1,2].includes(s.mode))mode=s.mode;if(/^#[0-9a-f]{6}$/i.test(s.color))color=s.color}catch{}
 const pick=modal.querySelector('input')
 function paint(){
  const dark=mode===2||(!mode&&media.matches)
  root.dataset.theme=dark?'dark':'light'
  let rgb=color.slice(1).match(/../g).map(s=>parseInt(s,16))
  const lum=()=>rgb.reduce((a,x,i)=>a+[.2126,.7152,.0722][i]*(x<11?x/3294.6:((x/255+.055)/1.055)**2.4),0)
  for(let i=0;i<60&&(dark?lum()<.36:lum()>.154);i++)rgb=rgb.map(n=>n*.93+(dark?17.85:0))
  root.style.setProperty('--green','rgb('+rgb.map(Math.round).join(',')+')')
  pick.value=color;modal.querySelector('code').textContent=color.toUpperCase()
  modal.querySelectorAll('[data-mode],[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===color||Number(b.dataset.mode)===mode)))
  try{localStorage.setItem('paperkit.theme',JSON.stringify({color,mode}))}catch{}
 }
 modal.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.id==='themeDone')return modal.close()
  if(b.id==='resetTheme'){mode=0;color=colors.松绿}
  if(b.dataset.mode)mode=+b.dataset.mode
  if(b.dataset.color)color=b.dataset.color
  paint()
 }
 pick.oninput=()=>{color=pick.value;paint()}
 document.querySelector('#palette').onclick=()=>modal.showModal()
 media.addEventListener('change',paint)
 paint()
})()
