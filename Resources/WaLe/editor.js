'use strict'
const el = id => document.getElementById(id)
const video = el('video')
let markers = [], editing = -1, media, mediaURL
function setMedia(file) {
  if (mediaURL) URL.revokeObjectURL(mediaURL)
  media = file
  video.src = mediaURL = URL.createObjectURL(file)
}
function render() {
  el('track').replaceChildren(...markers.map((m,i) => {
    const li = document.createElement('li')
    const edit = document.createElement('button'), remove = document.createElement('button')
    edit.textContent = m.at.toFixed(1)+'s · '+m.prompt
    edit.onclick = () => {
      editing=i; video.currentTime=m.at; el('time').value=m.at; el('question').value=m.prompt
      el('a').value=m.choices[0]; el('b').value=m.choices[1]
      el('kind').selectedIndex=m.targets?1:0; el('correct').selectedIndex=m.correct??0
      el('ta').value=m.targets?.[0]??''; el('tb').value=m.targets?.[1]??''
      changeKind(); el('save').textContent='Save marker'
    }
    remove.textContent='Remove'; remove.onclick=()=>{markers.splice(i,1);resetEdit();render()}
    li.append(edit,' ',remove); return li
  }))
}
function resetEdit(){editing=-1; el('save').textContent='Add marker'}
function changeKind(){el('grading').hidden=!!el('kind').selectedIndex;el('targets').hidden=!el('kind').selectedIndex}
el('kind').onchange=changeKind
el('at').onclick=()=>el('time').value=video.currentTime.toFixed(1)
el('source').onchange=()=>{if(el('source').files[0])setMedia(el('source').files[0])}
function validate(list) {
  if(!media || !Number.isFinite(video.duration))throw Error('Open an MP4 video first.')
  const validTime=t=>Number.isFinite(t)&&t>=0&&t<video.duration
  for(const m of list){
    if(!validTime(m.at)||!m.prompt.trim()||m.choices.length!==2||m.choices.some(x=>!x.trim()))throw Error('Check the marker time, prompt and choices.')
    if(m.targets ? m.targets.length!==2||!m.targets.every(validTime) : ![0,1].includes(m.correct))throw Error('Check the answer or scene destinations.')
  }
  if(new Set(list.map(m=>m.at)).size!==list.length)throw Error('Give each marker its own time.')
}
function action(id,fn){el(id).onclick=async()=>{try{el('status').textContent='';await fn()}catch(e){el('status').textContent=e.message}}}
action('save',()=>{
  const number=id=>el(id).valueAsNumber
  const m={at:number('time'),prompt:el('question').value,choices:[el('a').value,el('b').value]}
  if(el('kind').selectedIndex)m.targets=[number('ta'),number('tb')];else m.correct=el('correct').selectedIndex
  const next=markers.slice();next[editing<0?next.length:editing]=m;validate(next);markers=next.sort((a,b)=>a.at-b.at);resetEdit();render()
})
// This function is also embedded in exported lessons.
function playLesson(player,box,items){
  let seen=new Set(),pending=null,history=[],first=0,graded=0,tries=0
  function show(){
    const m=pending
    box.replaceChildren(document.createTextNode(m.prompt+' '))
    m.choices.forEach((choice,index)=>{
      const b=document.createElement('button');b.textContent=choice
      b.onclick=()=>{
        history.push(choice)
        if(!m.targets&&index!==m.correct){tries++;show();box.append(' Try again');return}
        if(!m.targets){graded++;if(!tries)first++}
        seen.add(m);pending=null;tries=0;box.replaceChildren()
        if(m.targets){const target=m.targets[index];items.filter(x=>x.at<target).forEach(x=>seen.add(x));player.currentTime=target}
        player.play().catch(()=>{})
      };box.append(b)
    })
  }
  player.onplay=()=>{if(pending)player.pause()}
  player.ontimeupdate=()=>{
    if(pending || player.paused)return
    const next=items.find(m=>!seen.has(m)&&m.at<=player.currentTime)
    if(next){pending=next;player.pause();player.currentTime=next.at;show()}
  }
  player.onended=()=>{box.textContent='Results · '+first+' of '+graded+' correct on first try. Comments · '+history.join(' → ')}
}
action('preview',()=>{
  validate(markers);video.pause();const p=el('demo').querySelector('video');p.controls=true;p.src=mediaURL
  el('overlay').replaceChildren();playLesson(p,el('overlay'),markers);el('demo').showModal();p.play().catch(()=>{})
})
el('close').onclick=()=>el('demo').close()
el('demo').onclose=()=>el('demo').querySelector('video').pause()
const json=value=>fflate.strToU8(JSON.stringify(value))
const escapeHTML=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
async function exportFile(h5p){
  validate(markers);if(!markers.length)throw Error('Add a marker first.')
  if(h5p&&markers.some(m=>m.targets))throw Error('Choose WaLe lesson for story branches.')
  const bytes=new Uint8Array(await media.arrayBuffer())
  const name='WaLe lesson'
  let files
  if(h5p){
    const dep=(machineName,minorVersion)=>({machineName,majorVersion:1,minorVersion})
    const interactions=markers.map(m=>({duration:{from:m.at,to:Math.min(video.duration,m.at+1)},pause:true,displayType:'poster',x:10,y:25,width:80,height:50,adaptivity:{requireCompletion:true},action:{library:'H5P.MultiChoice 1.16',subContentId:crypto.randomUUID(),metadata:{title:m.prompt,contentType:'Multiple Choice',license:'U'},params:{question:'<p>'+escapeHTML(m.prompt)+'</p>',answers:m.choices.map((c,i)=>({text:'<p>'+escapeHTML(c)+'</p>',correct:i===m.correct})),behaviour:{type:'single',enableRetry:true,randomAnswers:false}}}}))
    files={'h5p.json':json({title:name,language:'en',mainLibrary:'H5P.InteractiveVideo',embedTypes:['iframe'],license:'U',preloadedDependencies:[dep('H5P.InteractiveVideo',27),dep('H5P.MultiChoice',16)]}),'content/content.json':json({interactiveVideo:{video:{files:[{path:'videos/lesson.mp4',mime:'video/mp4'}]},assets:{interactions,bookmarks:[]}},override:{preventSkippingMode:'forward'}}),'content/videos/lesson.mp4':bytes}
  }else{
    const script='('+playLesson.toString()+')(document.querySelector("video"),document.querySelector("section"),'+JSON.stringify(markers).replace(/</g,'\\u003c')+')'
    files={'lesson.json':json({version:1,markers}),'lesson.mp4':bytes,'index.html':fflate.strToU8('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>WaLe lesson</title><style>body{max-width:900px;margin:4vh auto;padding:1em;background:#13202b;color:white;font:20px system-ui}video{width:100%}button{font:inherit;margin:.4em;padding:.4em}</style><video controls playsinline src="lesson.mp4"></video><section></section><script>'+script+'</script>')}
  }
  const url=URL.createObjectURL(new Blob([fflate.zipSync(files,{level:0})])),link=document.createElement('a')
  link.href=url;link.download=h5p?'lesson.h5p':'wale-lesson.zip';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
action('exportLesson',()=>exportFile(false));action('exportH5p',()=>exportFile(true))
el('project').onchange=async()=>{
  try{
    const file=el('project').files[0];if(!file)return
    const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()))
    const read=k=>JSON.parse(fflate.strFromU8(files[k]))
    let items,bytes
    if(files['lesson.json']){items=read('lesson.json').markers;bytes=files['lesson.mp4']}
    else{
      const iv=read('content/content.json').interactiveVideo
      if(!iv.assets.interactions.every(i=>i.action.library==='H5P.MultiChoice 1.16'&&i.action.params.answers.length===2&&i.action.params.answers.filter(a=>a.correct).length===1))throw Error('Open a WaLe two-choice H5P export.')
      const plain=s=>new DOMParser().parseFromString(s,'text/html').body.textContent
      items=iv.assets.interactions.map(i=>({at:i.duration.from,prompt:plain(i.action.params.question),choices:i.action.params.answers.map(a=>plain(a.text)),correct:i.action.params.answers.findIndex(a=>a.correct)}))
      bytes=files['content/'+iv.video.files[0].path]
    }
    if(!bytes||!Array.isArray(items))throw Error('Invalid lesson.')
    setMedia(new Blob([bytes],{type:'video/mp4'}));markers=items;resetEdit();render();el('status').textContent='Lesson opened.'
  }catch(e){el('status').textContent=e.message}
}
