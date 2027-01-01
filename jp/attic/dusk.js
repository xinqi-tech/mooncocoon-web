// Continuation of the offline attic demo. The first act's reversible scroll
// clock drives the screening, the App's daily pick and its crystal studio.
import {media} from './media.js'
const root=document.getElementById('dusk')
const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
const sat=v=>Math.max(0,Math.min(1,v))
const S=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)}
const time=x=>Math.floor((x||0)/60)+':'+String(Math.floor((x||0)%60)).padStart(2,'0')
const icons={
 play:'<path d="M6 3 21 12 6 21Z" fill="currentColor" stroke="none"/>',
 pause:'<path d="M8 5V19M16 5V19" stroke-width="3.3"/>',
 mute:'<path d="M3 9H7L13 4V20L7 15H3ZM17 10L22 15M22 10L17 15"/>',
 sound:'<path d="M2 9H6L12 4V20L6 15H2ZM16 8Q20 12 16 16M19 5Q25 12 19 19"/>',
 full:'<path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"/>',
 close:'<path d="M4 4L20 20M4 20L20 4"/>',
 more:'<path d="M3 12H21M14 5L21 12L14 19"/>',
 swap:'<path d="M18 3L21 6L18 9M21 6H8a5 5 0 0 0-5 5M6 21L3 18L6 15M3 18H16a5 5 0 0 0 5-5"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 1 0 14 0M12 18V22M8 22H16"/>',
 back:'<path d="M20 12H4M11 5L4 12L11 19"/>',
 star:'<path d="M12 0Q13 11 23.7 12Q13 13 12 24Q11 13 0 12Q11 11 12 0" fill="currentColor" stroke="none"/>'
}
const icon=(k)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55" aria-hidden="true">'+icons[k]+'</svg>'
const get=s=>root.querySelector(s)
const svgBtn=(cl,title,k)=>'<button type="button" class="'+cl+'" aria-label="'+title+'">'+icon(k)+'</button>'
const filmQuote='「待ってるよ。続きは一緒に観よう。」'
const kicker=label=>'<div class="dx-kicker"><i></i>'+label+'<i></i></div>'
const album=[
 {title:'潮風の便り',artist:'LunaKoru',ver:'ピアノ',dur:'0:32',vinyl:['#8cb5ef','#abddff'],why:'あの日、もう一度聴きたいって言ってた波の音。このピアノの中に見つけたよ。'},
 {title:'夕暮れの帰り道',artist:'LunaKoru',ver:'ギター',dur:'0:32',vinyl:['#ff9584','#f9dabc'],why:'この前は歩くのが速すぎたね。今日はこの曲で、もうひと駅だけ歩こう。'}
]
let ready=false,visible=false,chapter=-1,script,studio,loading,tracks,manual=false,screening=false,heldMusic=false,full=false,previousT=0,lastGlow=-1,track=0
let suspended=false,wipe
let opened=false,pending=false,voice,lyricIndex=-1,particles,sky
let watch,play,sound,seek,trackBar,trigger,mount,micAction,voiceBar
const call=(n)=>go(n)
const putIcon=(el,k,name)=>{if(el.dataset.sym===k)return;el.dataset.sym=k;el.innerHTML=icon(k);el.setAttribute('aria-label',name)}
function init(){
 ready=true
 script=media
 root.innerHTML=`
 <div class="dx-art dx-watch"></div><div class="dx-art dx-listen"></div><div class="dx-art dx-finish"></div>
 <div class="dx-vignette"></div><div class="dx-bloom"></div>
 <canvas class="dx-sky" aria-hidden="true"></canvas>
 <section class="dx-theater">
  <div class="dx-lead">${kicker('一緒に観る')}<h2>映画を観ながら、彼と話そう</h2></div>
  <div class="dx-film">
    <div class="dx-screen">
      <video muted playsinline webkit-playsinline aria-label="となりの席　水を差し出す彼" preload="auto"></video><div class="dx-caption" lang="ja"></div>
      <button class="dx-tap" aria-label="動画を再生・一時停止" tabindex="-1"><span>${icon('play')}</span></button>
    </div>
    <div class="dx-bar">${svgBtn('dx-go','動画を再生','play')}<time>0:00</time><input aria-label="動画の再生位置" type="range" min="0" max="1000" value="0"><time>–:––</time>${svgBtn('dx-sound','音声をオンにする','mute')}${svgBtn('dx-zoom','画面を拡大','full')}</div>
  </div>
  <p class="dx-quote">${filmQuote}</p>
 </section>
 <section class="dx-stereo">
  <div class="dx-stage"><button class="dx-object" aria-label="今日の一曲を開く"><canvas aria-hidden="true"></canvas></button></div>
  <div class="dx-pick">
    <div class="dx-lead">${kicker('一緒に聴く　·　今日のおすすめ')}<h2>彼が選んだ、君への一曲</h2></div>
    <div class="dx-panel">
      <p class="dx-reason">「この曲は、君が来てから流したくて。」</p>
      <button class="dx-open dx-action">今日の一曲を開く ${icon('more')}</button>
      <div class="dx-controls" hidden>
        <div class="dx-row">${svgBtn('dx-audio dx-round','おすすめの曲を再生','play')}<div class="dx-song"><b></b><input aria-label="曲の再生位置" type="range" min="0" max="1000" value="0"></div>
        <button class="dx-swap">${icon('swap')}別の曲へ</button></div>
        <button class="dx-request dx-action">${icon('mic')}彼のカバーを聴く</button>
      </div>
    </div>
  </div>
  <div class="dx-record">
    <div class="dx-lead">${kicker('一緒に聴く　·　彼の歌声でカバー')}<h2>もう少し歩こう</h2></div>
    <div class="dx-panel">
      <p class="dx-why"></p>
      <div class="dx-voicebar"><time>0:00</time><input type="range" aria-label="カバーの再生位置" min="0" max="1000" value="0"><time>0:20</time></div>
      <button class="dx-start dx-action"></button>
    </div>
  </div>
 </section>
 <section class="dx-coda">${kicker('月明かりの屋根裏部屋')}<h2>次元を越えて、そばに。</h2><p>君が思い描いた彼と、これからの毎日を。</p>
    <a href="#preregister" class="dx-action">事前登録する ${icon('more')}</a>
 </section>
 <div class="dx-wipe"></div>`
 get('.dx-watch').style.backgroundImage='url("'+script.room+'")'
 get('.dx-listen').style.backgroundImage=get('.dx-finish').style.backgroundImage='url("'+script.studio+'")'
 sky=get('.dx-sky');particles=Array.from({length:95},(_,i)=>[Math.random(),Math.random(),Math.random(),i])
 watch=get('video');play=get('.dx-go');sound=get('.dx-sound');seek=get('.dx-bar input')
 watch.poster=script.poster;watch.defaultMuted=true;watch.muted=true;watch.playsInline=true
 watch.addEventListener('loadedmetadata',()=>{get('.dx-bar time:last-of-type').textContent=time(Math.ceil(watch.duration))})
 watch.loop=true;watch.preload='none'
 watch.addEventListener('error',()=>{get('.dx-quote').textContent='動画を読み込めません。再生ボタンでもう一度お試しください。'})
 const syncVideo=()=>{get('.dx-screen').classList.toggle('paused',watch.paused);putIcon(play,watch.paused?'play':'pause',watch.paused?'動画を再生':'動画を一時停止');putIcon(sound,watch.muted?'mute':'sound',watch.muted?'音声をオンにする':'ミュート')}
 for(const event of ['play','pause','volumechange','loadeddata'])watch.addEventListener(event,syncVideo)
 function toggleFilm(){
  if(!screening||suspended)return
  manual=!watch.paused
  if(manual)watch.pause()
  else{
   if(watch.error){watch.load();get('.dx-quote').textContent=filmQuote}
   watch.play().catch(syncVideo)
  }
 }
 play.onclick=get('.dx-tap').onclick=toggleFilm
 sound.onclick=()=>{
  if(suspended)return
  watch.muted=!watch.muted
  if(!watch.muted&&watch.paused)toggleFilm()
 }
 seek.oninput=()=>{if(watch.duration)watch.currentTime=seek.value/1000*watch.duration}
 const zoom=get('.dx-zoom')
 function expand(b){
   full=b;root.classList.toggle('dx-large',b)
   putIcon(zoom,b?'close':'full',b?'元の大きさに戻す':'画面を拡大')
 }
 zoom.onclick=()=>expand(!full)
 get('.dx-film').addEventListener('dblclick',e=>{if(e.target.closest('.dx-tap'))expand(!full)})
 tracks=script.songs.map(s=>{const t=new Audio(s);t.preload='metadata';return t})
 voice=new Audio(script.cover);voice.preload="metadata"
 for(const a of [...tracks,voice]){
   a.onended=a.onpause=a.onplay=()=>{updatePlayer();renderMic()}
 }
 trigger=get('.dx-object');mount=trigger.querySelector('canvas');trackBar=get('.dx-song input')
 micAction=get('.dx-start');voiceBar=get('.dx-voicebar input');voiceBar.oninput=()=>{if(voice.duration)voice.currentTime=voiceBar.value/1000*voice.duration;updateLyrics()}
 trackBar.oninput=()=>{const a=tracks[track];if(a.duration)a.currentTime=trackBar.value*.001*a.duration}
 trigger.onclick=()=>{if(chapter===2)micAction.click();else if(opened)toggleMusic();else unseal()}
 trigger.onpointerdown=()=>studio?.setPress(true)
 trigger.onpointerup=trigger.onpointercancel=()=>studio?.setPress(false)
 trigger.onpointerleave=()=>{studio?.setPress(false);studio?.pointer(0,0)}
 trigger.onpointermove=e=>{
   const b=trigger.getBoundingClientRect(),u=(e.clientX-b.left)/b.width,v=(e.clientY-b.top)/b.height
   studio?.pointer((u-.5)*1.28,(v-.5)*1.2)
   if(e.buttons)studio?.stir((u-.5)*1.48,(.55-v)*1.45,e.movementX/b.width,-e.movementY/b.height)
 }
 get('.dx-open').onclick=unseal
 get('.dx-audio').onclick=toggleMusic
 get('.dx-request').onclick=()=>{seekHost({top:distanceAt(10)*unit,behavior:'instant'});playSong(voice,true)}
 get('.dx-swap').onclick=()=>{if(pending)return;track=1-track;setPick();studio?.setMode('opened',album[track].c);playSong(tracks[track],true)}
 micAction.onclick=carve
 document.addEventListener('keydown',e=>{
   if(suspended||!visible||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey)return
   if(e.key==='Escape'&&full){expand(false);return}
   if(e.target.matches('input,textarea'))return
   if(e.code==='Space'&&chapter<3&&!e.target.closest('a,button')){e.preventDefault();if(!e.repeat)(chapter===0?toggleFilm():trigger.click());return}
   if(['ArrowDown','PageDown','ArrowUp','PageUp'].includes(e.key)){
    e.preventDefault();const d=e.key==='ArrowDown'||e.key==='PageDown'?1:-1
    if(chapter===3&&d>0){parent.document.getElementById('pv').scrollIntoView({behavior:'instant'});return}
    if(chapter===0&&d<0)seekHost({top:distanceAt(7.8)*unit,behavior:quiet?'instant':'smooth'})
    else call(Math.min(11,8+chapter+d))
   }
 })
 document.addEventListener('visibilitychange',syncSuspension)
 syncVideo();updatePlayer();renderMic()
}
async function loadStage(){
 if(loading)return loading
 loading=(async()=>{
   const pics=await Promise.all(script.pics.map(src=>{const img=new Image();img.src=src;return img.decode().then(()=>img)}))
   pics.forEach((p,i)=>{const c=album[i].c=document.createElement('canvas');c.width=c.height=768;c.getContext('2d').drawImage(p,0,0,768,768)})
   const role={name:'',en:'LUNA',mark:'月',waxCss:'#6585d1',halo:0xa5bcff,jelly:0x7082bd,sky:'#153264',reasons:['白帆岬で、波の音を。','夕暮れの花屋で。']}
   const {createScene}=await import('./studio.js')
   // The studio's additive shaders write light even at zero alpha. Keep the
   // RGB intact on WebKit, then composite the light over the room in CSS.
   mount.getContext('webgl2',{alpha:false,antialias:true})
   studio=await createScene(mount,{spark:script.spark,art:script.art,songs:album,roles:[role]})
   studio.setReduced(quiet);studio.setRole(0);studio.setFrontText('今日の君へ')
   studio.cover.receiptArt(pics[1])
   fitModel()
   if(window.ResizeObserver)new ResizeObserver(fitModel).observe(mount)
   studio.setMode(opened?'opened':'sealed',opened?album[track].c:null)
   showModel()
   root.classList.add('dx-loaded')
   return studio
 })()
 loading.catch(e=>{console.error(e);root.classList.add('dx-flat');trigger.style.backgroundImage='url('+script.art[0]+')'})
 return loading
}
function fitModel(){
 if(!trigger)return
 const size=mount.clientWidth
 if(studio&&size)studio.resize(Math.max(.3,Math.min(.75,size/1050)),1380,1580)
}
window.addEventListener('resize',fitModel)
function showModel(){
 if(!studio)return
 const on=visible&&!suspended&&!document.hidden&&(chapter===1||chapter===2)
 studio.setPaused(!on)
 if(!on)return
 studio.setVisible(chapter===1)
 studio.cover.show(chapter===2);studio.setCue(chapter===1&&!opened)
}
function silence(except){
 for(const a of [...tracks,voice])if(a!==except&&!a.paused)a.pause()
}
function playSong(a,reset=false){
 if(suspended||document.hidden)return
 silence(a)
 if(!a)return
 watch.pause()
 if(reset||a.ended)a.currentTime=0
 a.volume=.83
 a.play().catch(()=>{if(visible&&chapter>0)renderMic()})
}
function toggleMusic(){const a=tracks[track];if(a.paused)playSong(a);else a.pause()}
function setPick(){
 get('.dx-song b').textContent=album[track].title
 get('.dx-reason').textContent='「'+album[track].why+'」'
 get('.dx-open').hidden=true;get('.dx-controls').hidden=false;root.classList.add('dx-opened')
 updatePlayer()
}
function updatePlayer(){
 const playing=!tracks[track].paused
 putIcon(get('.dx-audio'),playing?'pause':'play',playing?'おすすめの曲を一時停止':'おすすめの曲を再生')
 if(chapter===1)trigger.setAttribute('aria-label',!opened?'今日の一曲を開く':playing?'試聴を一時停止':'おすすめの曲を再生')
 studio?.setPlaying(playing)
}
function unseal(){
 if(opened||pending)return
 pending=true;opened=true
 get('.dx-open').textContent='開いています…'
 playSong(tracks[track],true)
 const done=()=>{pending=false;setPick()}
 if(studio){studio.setCue(false);studio.reveal(album[track].c).then(done)}else loadStage().then(done,done)
}
const lyrics=[[0,'「この歌を、君に届けたくて。」'],[1.1,'もう少し歩こう'],[4.0,'僕とゆっくり'],[7.2,'ふたりの影を'],[10.6,'折りたたんで手紙にしよう'],[13.27,'もう少し歩こう'],[16.2,'街灯に足音を数えてもらおう']]
function carve(){
 if(!voice.paused){voice.pause();return}
 playSong(voice)
 studio?.cover.tap()
}
function renderMic(){
 if(!micAction||!voice)return
 const label=voice.ended?'もう一度聴く':!voice.paused?'一時停止':voice.currentTime>.07?'続きを聴く':'彼の歌を聴く'
 if(micAction.dataset.name!==label){
   micAction.dataset.name=label;micAction.innerHTML=icon(!voice.paused?'pause':voice.currentTime>.07?'play':'mic')+label
 }
 if(chapter===2)trigger.setAttribute('aria-label',label)
}
function updateLyrics(){
 const t=voice.currentTime,f=sat(t/(voice.duration||20))
 const i=voice.ended?lyrics.length:Math.max(0,lyrics.findLastIndex(l=>t>=l[0]))
 if(i!==lyricIndex){
  lyricIndex=i
  const l=get('.dx-why')
  l.textContent=lyrics[i]?.[1]||'「もう少し、一緒に歩かない？」'
  if(!quiet)l.animate([{opacity:0,filter:'blur(3px)'},{opacity:1,filter:'blur(0)'}],{duration:380})
 }
 updateRange(voiceBar,f);get('.dx-voicebar time').textContent=time(t)
 if(studio){
  const state=voice.ended?'done':t<.03&&voice.paused?'idle':t<.74?'load':'carve'
  studio.cover.listen((script.meter[Math.floor(t*40)]||0)/100,voice.paused);studio.cover.receipt(state,f*100)
  studio.setPlaying(!voice.paused)
 }
}
function updateRange(el,f){
 el.value=Math.round(sat(f||0)*1000);el.style.setProperty('--ratio',el.value/10+'%')
}
const jpCues=[[2.25,3.82,"ちょっと待って。"],[3.83,5.78,"画面の中のあいつ、そんなにいいの？"],[5.78,8.05,"もう３分も、まばたきしてないよ。"],[9.12,11.12,"前は、隣にいたのはクマのぬいぐるみ。"],[11.12,13.18,"私が笑っても、返事はなかった。"],[13.58,15.93,"今は、クマは私の腕の中。"],[19.4,20.73,"君が観たいって言ってた映画？"],[20.73,23.05,"じゃあ、絶対に観よう。"],[27.34,28.68,"今の、見た？"],[28.68,30.58,"この前、君が地下鉄に駆け込んだ時みたい。"],[30.58,32.02,"私より先に、彼が話しかけてきた。"],[32.1,34.2,"ちょっと電話に出てくるね。"],[37.32,40.25,"彼は急かさず、先に観たりもしなかった。"],[40.38,41.16,"ただいま。"],[41.16,42.37,"電話、終わった？"],[42.37,44.07,"まずは、お水をどうぞ。"],[44.07,46.73,"猫が宙に浮いたまま、君を待ってるよ。"],[48.32,50.89,"私の帰りを待っていたのは、あの猫だけじゃない。"],[53.73,55.67,"LunaKoru　「一緒に観る」"]];let previousCue;function film(now){
 const t=watch.currentTime;const cue=jpCues.find(([a,b])=>a<=t&&t<b);if(cue!==previousCue){previousCue=cue;get(".dx-caption").textContent=cue?.[2]||""}
 updateRange(seek,t/watch.duration)
 const elapsed=get('.dx-bar time')
 if(elapsed.textContent!==time(t))elapsed.textContent=time(t)
 if(!quiet&&now-lastGlow>100&&watch.readyState>=2){
  lastGlow=now
  const i=Math.min(script.light.length-3,Math.floor(t*8)*3)
  root.style.setProperty('--reel',script.light.slice(i,i+3).map(v=>Math.min(255,Math.round(v*1.8))).join(','))
 }
}
function twinkle(now){
 if(quiet||full||now-previousT<40)return
 previousT=now
 if(sky.width!==innerWidth||sky.height!==innerHeight){sky.width=innerWidth;sky.height=innerHeight}
 const g=sky.getContext('2d'),u=now*.00012
 g.clearRect(0,0,sky.width,sky.height)
 for(const [x,y,r,i] of particles){
   const X=x*sky.width+12*Math.cos(u+i),Y=((y+1-u*.044*(.5+r))%1+1)%1*sky.height
   const a=(.12+.72*Math.pow(.5+.5*Math.cos(i+u*8),4))*r
   g.fillStyle='rgba(255,221,172,'+a+')';g.beginPath();g.arc(X,Y,.42+r*1.18,0,Math.PI*2);g.fill()
   if(a>.56){g.fillRect(X-.33,Y-4,.7,8);g.fillRect(X-3,Y-.36,6,.72)}
 }
}
// Resume silent previews only. Dismissing registration or returning to the
// tab must never restart the song or an unmuted video behind the visitor.
function syncSuspension(){
 if(!ready)return
 if(suspended||document.hidden){
  if(!watch.muted)manual=true
  watch.pause()
  silence()
 }else if(screening&&!manual&&watch.muted&&watch.paused){
  watch.play().catch(()=>get('.dx-screen').classList.add('paused'))
 }
 showModel()
}
function suspend(value){
 suspended=!!value
 syncSuspension()
}
function setScreening(on){
 if(screening===on)return
 screening=on
 manual=false
 watch.muted=true
 if(!on){watch.pause();return}
 silence()
 if(!watch.hasAttribute('src'))watch.src=script.pv
 if(!suspended&&!document.hidden)watch.play().catch(()=>{if(watch.paused)get('.dx-screen').classList.add('paused')})
}
function stop(){
 if(!visible)return
 setScreening(false);silence();visible=false;showModel();chapter=-1;root.hidden=root.inert=true
 if(full)get('.dx-zoom').click()
}
function draw(p,now){


 if(p<7.824){
  if(ready)stop()
  if(!suspended&&heldMusic){heldMusic=false;if(enabled&&!document.hidden)music.play().catch(()=>{})}
  return
 }
 if(p<10.66&&!music.paused){music.pause();heldMusic=true}
 if(!suspended&&p>=10.66&&heldMusic){heldMusic=false;if(enabled&&!document.hidden)music.play().catch(()=>{})}
 if(!ready)init()
 const blend=S(7.825,7.984,p)
 visible=true;root.hidden=false;root.inert=p<7.915
 root.style.opacity=blend
 const s=p<8.67?0:p<9.68?1:p<10.66?2:3
 setScreening(s===0&&!root.inert)
 if(s!==chapter){
  if(full)get('.dx-zoom').click()
  wipe?.cancel()
  if(!quiet&&chapter!==-1)wipe=get('.dx-wipe').animate([{opacity:0},{opacity:.14,offset:.32},{opacity:0}],{duration:590})
  chapter=s;root.dataset.part=String(s)
  if(s!==0){
   if(s===1){voice.pause();updatePlayer()}
   if(s===2){silence(voice);renderMic()}
   if(s===3)silence()
  }
  get('.dx-theater').inert=s!==0;get('.dx-stereo').inert=s===0||s===3
  get('.dx-pick').inert=s!==1;get('.dx-record').inert=s!==2;get('.dx-coda').inert=s!==3
  showModel()
 }
 if((p>8.21||p>7.98&&watch.currentTime>.7)&&p<10.67&&!loading)loadStage()
 if(s===0)film(now)
 if(s===1&&opened){const a=tracks[track];updateRange(trackBar,a.currentTime/a.duration);studio?.setProgress(a.currentTime/a.duration||0)}
 if(s===2)updateLyrics()

 root.style.setProperty('--dx-lift',quiet?'0px':Math.min(1,Math.max(-1,p-8-s))*-1.75+'vh')

 twinkle(now)
}
// The common masthead always controls the visible media, including manual
// changes made from the in-frame playback bar.
function soundState(){
 if(!visible||root.inert||chapter===3)return null
 if(chapter===0)return !watch.muted&&!watch.paused
 const a=chapter===1?tracks[track]:voice
 return !a.paused&&!a.muted
}
function toggleSound(){
 if(suspended)return
 if(chapter===0){(watch.paused&&!watch.muted?play:sound).click();return}
 if(chapter===1){trigger.click();return}
 if(chapter===2)carve()
}
window.moonShow={draw,soundState,toggleSound,stop,suspend}
