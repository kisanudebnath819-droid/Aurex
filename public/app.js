const form=document.getElementById("composer"),input=document.getElementById("question"),messages=document.getElementById("messages");
const profileBtn=document.getElementById("profileBtn"),profileScreen=document.getElementById("profileScreen"),profileBack=document.getElementById("profileBack");
const sendBtn=document.getElementById("sendBtn"),ownerBtn=document.getElementById("ownerBtn"),welcomeNote=document.getElementById("welcomeNote"),ownerPanel=document.getElementById("ownerPanel");
const attachBtn=document.getElementById("attachBtn"),attachMenu=document.getElementById("attachMenu"),attachmentPreview=document.getElementById("attachmentPreview");
// Keep the attachment sheet outside transformed composer/layout containers.
// This prevents mobile browsers from positioning it relative to the chat panel.
const attachBackdrop=document.createElement("div");
attachBackdrop.id="attachBackdrop";
attachBackdrop.hidden=true;
attachBackdrop.setAttribute("aria-hidden","true");
document.body.appendChild(attachBackdrop);
document.body.appendChild(attachMenu);
function setAttachMenuOpen(open){
 attachMenu.hidden=!open;
 attachBackdrop.hidden=!open;
 document.body.classList.toggle("attachment-open",open);
}

const voiceWelcome=document.getElementById("voiceWelcome"),startNewChatVoice=document.getElementById("startNewChatVoice"),voiceWelcomeClose=document.getElementById("voiceWelcomeClose"),voicePauseBtn=document.getElementById("voicePauseBtn");
const voiceLaunchBtn=document.getElementById("voiceLaunchBtn"),voiceScreen=document.getElementById("voiceScreen"),voiceCloseBtn=document.getElementById("voiceCloseBtn"),voiceMuteBtn=document.getElementById("voiceMuteBtn"),voiceEndBtn=document.getElementById("voiceEndBtn"),voiceCallEndBtn=document.getElementById("voiceCallEndBtn"),voiceStatus=document.getElementById("voiceStatus"),voiceTranscript=document.getElementById("voiceTranscript"),voiceOrb=document.getElementById("voiceOrb"),voiceLanguageBtn=document.getElementById("voiceLanguageBtn");
/* Voice assistant is embedded directly in the first welcome slide. */
if(voiceScreen){voiceScreen.hidden=true;voiceScreen.setAttribute("aria-hidden","true");}
if(voiceWelcome)voiceWelcome.hidden=true;
document.body.classList.remove("voice-open");
let voiceRecognition=null,voiceActive=false,voiceMuted=false,voiceSpeaking=false,voicePaused=false,voiceLanguageIndex=0;
const voiceLanguages=[{label:"ENGLISH (INDIA)",code:"en-IN"},{label:"বাংলা (INDIA)",code:"bn-IN"},{label:"HINDI (INDIA)",code:"hi-IN"}];
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;

// Select an installed voice when available, but always set the requested language.
// Android Chrome may initially return an empty voice list; the utterance still speaks
// with the browser default voice rather than failing because no voice was found.
function applyPreferredVoice(utterance, language="en-IN"){
 const lang=String(language||"en-IN");
 utterance.lang=lang;
 if(!("speechSynthesis" in window))return utterance;
 const voices=window.speechSynthesis.getVoices?.()||[];
 const normalized=lang.toLowerCase();
 const exact=voices.find(v=>String(v.lang||"").toLowerCase()===normalized);
 const regional=voices.find(v=>String(v.lang||"").toLowerCase().startsWith(normalized.split("-")[0]));
 const chosen=exact||regional;
 if(chosen)utterance.voice=chosen;
 return utterance;
}
// AUREX expressive robot: shake blush, raised-phone fear, fall reaction and head-pat happiness.
let robotTiltX=0,robotTiltY=0,robotFallWarned=false,robotFallSpeaking=false;
let robotDownMotionAt=0,robotTouchHandled=false,robotLastShakeAt=0,robotShakeHits=[];
let robotFreeFallAt=0,robotLastDanceAt=0,robotLastMotionMagnitude=0;
function robotMood(name,status,line,voiceText,pitch=1.1,rate=1){
 if(!voiceOrb)return;
 ["blushing","scared","crying","happy","dancing","sleepy","surprised","angry","sad","excited","bored","curious","laughing","falling","love","confused"].forEach(c=>voiceOrb.classList.remove(c));
 voiceOrb.classList.add(name);
 if(status)setVoiceStatus(status,line||"");
 if(voiceText&&"speechSynthesis" in window){
  window.speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(voiceText);
  applyPreferredVoice(u,voiceLanguages[voiceLanguageIndex]?.code||"en-IN");
  u.pitch=pitch;u.rate=rate;
  voiceSpeaking=true;u.onend=()=>{voiceSpeaking=false;voiceOrb.classList.remove(name);if(voiceActive&&!voiceMuted&&!voicePaused&&!robotFallSpeaking)setTimeout(()=>startVoiceRecognition(),500)};
  u.onerror=()=>{voiceSpeaking=false;};
  window.speechSynthesis.speak(u);
 }
}
function robotMoodClear(delay=1800){
 setTimeout(()=>{if(voiceOrb&&!robotFallSpeaking)voiceOrb.classList.remove("blushing","scared","crying","happy","dancing","sleepy","surprised","angry","sad","excited","bored","curious","laughing","falling","love","confused")},delay);
}
// Small autonomous idle personality while the voice companion is open.
let robotLastInteraction=Date.now(),robotIdleTimer=null,robotTapAt=0;
function robotReact(name,status,line,voiceText,pitch=1.08,rate=1){
 robotLastInteraction=Date.now();robotMood(name,status,line,voiceText,pitch,rate);robotMoodClear(2600);
}
function startRobotIdle(){
 clearInterval(robotIdleTimer);
 robotIdleTimer=setInterval(()=>{
  if(!voiceActive||voiceSpeaking||voiceMuted||voicePaused||!voiceOrb||Date.now()-robotLastInteraction<20000)return;
  const moods=[
   ["sleepy","Yawn…","A little sleepy…","Yaaawn… I could use a tiny nap.",.82,.82],
   ["curious","Hmm?","I wonder what's next…","Hmm? What shall we do next?",1.18,.96],
   ["happy","Hehe!","I'm happy you're here!","Hehe! I'm happy you're here with me!",1.28,1.02],
   ["bored","Hmm…","I'm waiting for you…","I'm getting a little bored. Talk to me!",.92,.9]
  ];
  const m=moods[Math.floor(Math.random()*moods.length)];robotReact(...m);
 },11000);
}
function stopRobotIdle(){clearInterval(robotIdleTimer);robotIdleTimer=null;}
// Ambient music listener: listens only while the voice companion is open and microphone permission is granted.
let robotMusicStream=null,robotMusicContext=null,robotMusicFrame=0,robotMusicPeaks=[],robotMusicLastDance=0;
async function startRobotMusicListener(){
 if(robotMusicStream||!navigator.mediaDevices?.getUserMedia||!voiceActive)return;
 try{
  robotMusicStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  robotMusicContext=new (window.AudioContext||window.webkitAudioContext)();
  const source=robotMusicContext.createMediaStreamSource(robotMusicStream),analyser=robotMusicContext.createAnalyser();
  analyser.fftSize=1024;source.connect(analyser);const samples=new Uint8Array(analyser.fftSize);let lastPeak=0;
  const scan=()=>{
   if(!voiceActive||!robotMusicStream)return;
   analyser.getByteTimeDomainData(samples);let sum=0;for(let i=0;i<samples.length;i++){const v=(samples[i]-128)/128;sum+=v*v;}
   const rms=Math.sqrt(sum/samples.length),now=Date.now();
   if(rms>.045&&now-lastPeak>180){robotMusicPeaks.push(now);lastPeak=now;}
   robotMusicPeaks=robotMusicPeaks.filter(t=>now-t<4200);
   if(robotMusicPeaks.length>=9&&now-robotMusicLastDance>9000&&!voiceSpeaking&&!voiceMuted&&!voicePaused){
    robotMusicLastDance=now;robotMusicPeaks=[];robotLastInteraction=now;voiceOrb.classList.add("dancing");
    setVoiceStatus("Music detected! 🎵","I hear music! Let's dance together!");
    if(!voiceSpeaking)robotMood("excited","Yay! Music!","I hear music! Let's dance!","Yay! I hear music! Let's dance together!",1.3,1.08);
    setTimeout(()=>voiceOrb?.classList.remove("dancing"),6500);
   }
   robotMusicFrame=requestAnimationFrame(scan);
  };scan();
 }catch(e){stopRobotMusicListener();}
}
function stopRobotMusicListener(){
 if(robotMusicFrame)cancelAnimationFrame(robotMusicFrame);robotMusicFrame=0;
 if(robotMusicStream){robotMusicStream.getTracks().forEach(t=>t.stop());robotMusicStream=null;}
 if(robotMusicContext){robotMusicContext.close().catch(()=>{});robotMusicContext=null;}
 robotMusicPeaks=[];
}
window.addEventListener("devicemotion",event=>{
 const a=event.accelerationIncludingGravity||event.acceleration;
 if(!a)return;
 const x=Number(a.x)||0,y=Number(a.y)||0,z=Number(a.z)||0;
 const magnitude=Math.hypot(x,y,z);
 const now=Date.now();
 if(magnitude>18)robotDownMotionAt=now;
 // Repeated sharp movement = shake. Require the voice screen to be active.
 const delta=Math.abs(magnitude-robotLastMotionMagnitude);
 if(voiceActive&&delta>8&&magnitude>12){
  robotShakeHits.push(now);robotShakeHits=robotShakeHits.filter(t=>now-t<1100);
  if(robotShakeHits.length>=3&&now-robotLastShakeAt>3500){
   robotLastShakeAt=now;robotShakeHits=[];
   robotMood("blushing","Hehe!","You're making me blush!","Hehe! Stop shaking me, I'm blushing!",1.35,1.08);
   robotMoodClear(2600);
  }
 }
 // Brief low-g followed by impact: act as if the phone was dropped.
 if(magnitude<3.2&&robotFreeFallAt===0)robotFreeFallAt=now;
 if(robotFreeFallAt&&now-robotFreeFallAt<1500&&magnitude>17&&voiceActive){
  robotFreeFallAt=0;
  robotMood("crying","Ouch!","That scared me… please be gentle!","Oww! I fell down! That hurt. Please pick me up!",.72,.88);
  robotMoodClear(4200);
 }
 if(robotFreeFallAt&&now-robotFreeFallAt>1500)robotFreeFallAt=0;
 robotLastMotionMagnitude=magnitude;
},{passive:true});
window.addEventListener("deviceorientation",event=>{
 if(!voiceOrb||!voiceActive||event.gamma==null||event.beta==null)return;
 const beta=Number(event.beta),gamma=Number(event.gamma),now=Date.now();
 robotTiltX=Math.max(-10,Math.min(10,gamma*.20));
 robotTiltY=Math.max(-9,Math.min(9,(beta-25)*.10));
 const wrap=voiceOrb.querySelector(".voice-robot-wrap");
 if(wrap){wrap.style.setProperty("--robot-tilt",robotTiltX.toFixed(1)+"deg");wrap.style.setProperty("--robot-x",(robotTiltX*.65).toFixed(1)+"px");wrap.style.setProperty("--robot-y",(robotTiltY*.45).toFixed(1)+"px")}
 // Quickly lifting/pointing the phone upward gives the robot a frightened reaction.
 const raised=beta<8;
 if(raised&&!voiceOrb.classList.contains("scared")&&now-robotLastDanceAt>5000){
  robotLastDanceAt=now;
  robotMood("angry","Hey!","Hey! Put me down gently!","Hey! That was sudden! Put me down gently, please!",.78,.92);
  robotMoodClear(5200);
 }
 const tippedDown=(beta>72&&now-robotDownMotionAt<900);
 if(tippedDown&&!robotFallWarned&&!robotFallSpeaking){
  robotFallWarned=true;robotFallSpeaking=true;
  robotMood("scared","Whoa!","I'm going to fall!","Whoa! I'm falling! Help me!",.72,.92);
  const reset=()=>{robotFallSpeaking=false;voiceOrb.classList.remove("scared");if(voiceActive&&!voiceMuted&&!voicePaused)setTimeout(()=>startVoiceRecognition(),450)};
  if("speechSynthesis" in window){
   const check=setInterval(()=>{if(!window.speechSynthesis.speaking){clearInterval(check);reset()}},250);
   setTimeout(()=>{clearInterval(check);reset()},4500);
  }else reset();
 }else if(!tippedDown&&beta<42)robotFallWarned=false;
},{passive:true});
// Touch reactions are classified against the visible robot image, not the whole panel.
const pickers=["cameraInput","photoInput","fileInput"].map(id=>document.getElementById(id));
let history=[],attachments=[],busy=false,ownerToken="";
const creditCount=document.getElementById("creditCount"),creditReset=document.getElementById("creditReset");
let userId=localStorage.getItem("ddai_user_id")||("u_"+crypto.randomUUID().replace(/-/g,""));
localStorage.setItem("ddai_user_id",userId);
const cachedProfileName=localStorage.getItem("ddai_account_name")||"AUREX AI USER";
const cachedProfileEmail=localStorage.getItem("ddai_account_email")||"Sign in to sync your chats";
const sideNameEl=document.getElementById("sidebarProfileName"),sideEmailEl=document.getElementById("sidebarProfileEmail"),sideUserEl=document.getElementById("sidebarProfileUsername");
if(sideNameEl)sideNameEl.textContent=cachedProfileName;
if(sideEmailEl)sideEmailEl.textContent=cachedProfileEmail;
if(sideUserEl)sideUserEl.textContent="@"+(cachedProfileName.split("@")[0].replace(/[^a-z0-9_]/gi,"").toLowerCase()||"user");
function renderCredits(data){if(!data)return;if(creditCount)creditCount.textContent=String(data.remaining);if(creditReset){if(data.remaining<=0&&data.resetAt){const mins=Math.max(1,Math.ceil((data.resetAt-Date.now())/60000));creditReset.textContent="Refreshes in about "+Math.floor(mins/60)+"h "+(mins%60)+"m";}else creditReset.textContent="";}}
async function refreshCredits(){try{const r=await fetch("/api/credits?user="+encodeURIComponent(userId));const d=await r.json();if(r.ok)renderCredits(d);}catch{}}
refreshCredits();

// ChatGPT-inspired navigation drawer and lightweight local chat list.
const sidebar=document.getElementById("chatSidebar"),sidebarBackdrop=document.getElementById("sidebarBackdrop"),sidebarHistory=document.getElementById("sidebarHistory");
function closeSidebar(){sidebar.hidden=true;sidebarBackdrop.hidden=true;document.body.classList.remove("sidebar-open")}
function openSidebar(){sidebar.hidden=false;sidebarBackdrop.hidden=false;document.body.classList.add("sidebar-open")}
document.getElementById("menuToggle").addEventListener("click",openSidebar);
document.getElementById("sidebarClose").addEventListener("click",closeSidebar);
sidebarBackdrop.addEventListener("click",closeSidebar);
let currentChatId="chat_"+Date.now();
const sessionsKey=()=> "ddai_chat_sessions_"+userId;
function readChatSessions(){try{const v=JSON.parse(localStorage.getItem(sessionsKey())||"[]");return Array.isArray(v)?v:[]}catch(_){return []}}
function renderSidebarSessions(){
 if(!sidebarHistory)return;sidebarHistory.replaceChildren();
 const sessions=readChatSessions().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 if(!sessions.length){const empty=document.createElement("div");empty.className="sidebar-empty";empty.textContent="Your recent chats will appear here.";sidebarHistory.append(empty);return}
 sessions.forEach(session=>{
  const row=document.createElement("div");row.className="sidebar-history-row";
  const open=document.createElement("button");open.type="button";open.className="sidebar-history-item";open.textContent=session.title||"New conversation";
  open.addEventListener("click",()=>{loadChatSession(session.id);closeSidebar()});
  const more=document.createElement("button");more.type="button";more.className="sidebar-chat-more";more.textContent="⋯";more.setAttribute("aria-label","Chat options");
  more.addEventListener("click",()=>{const choice=prompt("Chat options: type rename or delete","");if(choice==="delete"){localStorage.setItem(sessionsKey(),JSON.stringify(readChatSessions().filter(x=>x.id!==session.id)));renderSidebarSessions()}else if(choice==="rename"){const name=prompt("Chat name",session.title||"");if(name){const list=readChatSessions(),item=list.find(x=>x.id===session.id);if(item)item.title=name.slice(0,60);localStorage.setItem(sessionsKey(),JSON.stringify(list));renderSidebarSessions()}}});
  row.append(open,more);sidebarHistory.append(row);
 });
}
function persistCurrentSession(){
 if(localStorage.getItem("ddai_device_connected")!=="yes")return;
 const saved=Array.from(messages.querySelectorAll(":scope > .message")).map(el=>({role:el.classList.contains("user")?"user":"assistant",text:el.querySelector(".message-content")?.textContent||""})).filter(x=>x.text);
 if(!saved.length)return;
 const sessions=readChatSessions(),old=sessions.find(x=>x.id===currentChatId),first=saved.find(x=>x.role==="user")?.text||"New conversation";
 const item={id:currentChatId,title:(old?.title||first).trim().replace(/\\s+/g," ").slice(0,48),messages:saved.slice(-80),updatedAt:Date.now()};
 try{localStorage.setItem(sessionsKey(),JSON.stringify([item,...sessions.filter(x=>x.id!==currentChatId)].slice(0,60)))}catch(_){}
 renderSidebarSessions();
}
function loadChatSession(id){const item=readChatSessions().find(x=>x.id===id);if(!item)return;currentChatId=id;messages.replaceChildren();welcomeNote.hidden=true;history=[];(item.messages||[]).forEach(m=>{addMessage(m.role,m.text);history.push({role:m.role,text:m.text})});history=history.slice(-12);input.value="";resizeInput()}
document.getElementById("sidebarNewChat").addEventListener("click",()=>{currentChatId="chat_"+Date.now();history=[];messages.replaceChildren();welcomeNote.hidden=false;input.value="";resizeInput();closeSidebar();input.focus()});
document.getElementById("sidebarAccount").addEventListener("click",()=>{closeSidebar();profileScreen.hidden=false;profileScreen.setAttribute("aria-hidden","false");document.body.classList.add("profile-open")});
document.querySelectorAll("[data-sidebar-info]").forEach(b=>b.addEventListener("click",()=>{const name=b.dataset.sidebarInfo;closeSidebar();addMessage("assistant",name+" is part of the AUREX AI experience. More features will be added here.")}));
function rememberSidebarChat(){renderSidebarSessions()}

async function checkOwnerNotice(){try{const r=await fetch("/api/notifications?user="+encodeURIComponent(userId));const d=await r.json();if(d.notice){addMessage("assistant","✓  "+d.notice.message);}}catch{}}
setInterval(checkOwnerNotice,4000);
function appendInlineMarkdown(parent,source){
 const text=String(source||'');
 const token=/(!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_|`([^`]+)`)/g;
 let last=0,match;
 while((match=token.exec(text))){if(match.index>last)parent.appendChild(document.createTextNode(text.slice(last,match.index)));
  if(match[3]){const img=document.createElement('img');img.src=match[3];img.alt=match[2]||'Generated image';img.loading='lazy';img.className='assistant-generated-image';img.onerror=()=>{img.replaceWith(document.createTextNode('[Image could not be loaded]'))};parent.appendChild(img)}
  else if(match[5]){const a=document.createElement('a');a.href=match[5];a.textContent=match[4];a.target='_blank';a.rel='noopener noreferrer';parent.appendChild(a)}
  else if(match[6]||match[7]){const el=document.createElement('strong');el.textContent=match[6]||match[7];parent.appendChild(el)}
  else if(match[8]||match[9]){const el=document.createElement('em');el.textContent=match[8]||match[9];parent.appendChild(el)}
  else if(match[10]){const el=document.createElement('code');el.textContent=match[10];parent.appendChild(el)}
  last=token.lastIndex;
 }
 if(last<text.length)parent.appendChild(document.createTextNode(text.slice(last)));
}
function renderAssistantMarkdown(source,parent){
 const lines=String(source||'').replace(/\r/g,'').split('\n');let paragraph=[],list=null,code=null;
 const flushParagraph=()=>{if(!paragraph.length)return;const p=document.createElement('p');appendInlineMarkdown(p,paragraph.join(' '));parent.appendChild(p);paragraph=[]};
 const closeList=()=>{if(list){parent.appendChild(list);list=null}};
 for(const line of lines){
  if(line.trim().startsWith('```')){flushParagraph();closeList();if(code){parent.appendChild(code);code=null}else{code=document.createElement('pre');code.className='assistant-code';code._code=document.createElement('code');code.appendChild(code._code)}continue}
  if(code){code._code.textContent+=(code._code.textContent?'\n':'')+line;continue}
  const trimmed=line.trim();
  if(!trimmed){flushParagraph();closeList();continue}
  const heading=trimmed.match(/^(#{1,3})\s+(.+)$/);
  if(heading){flushParagraph();closeList();const h=document.createElement('h'+heading[1].length);appendInlineMarkdown(h,heading[2]);parent.appendChild(h);continue}
  const item=trimmed.match(/^([-*+] |\d+[.)] )(.*)$/);
  if(item){flushParagraph();const ordered=/^\d/.test(item[1]);if(!list||list.tagName.toLowerCase()!==(ordered?'ol':'ul')){closeList();list=document.createElement(ordered?'ol':'ul')}const li=document.createElement('li');appendInlineMarkdown(li,item[2]);list.appendChild(li);continue}
  paragraph.push(trimmed);
 }
 flushParagraph();closeList();if(code)parent.appendChild(code);
}
function addMessage(role,text,images=[]){
 const wrap=document.createElement("div");wrap.className=`message ${role}`;
 const bubble=document.createElement("div");bubble.className="bubble";
 if(images.length){const gallery=document.createElement("div");gallery.className="message-images";images.forEach(src=>{const im=document.createElement("img");im.src=src;im.alt="Uploaded image";im.loading="lazy";gallery.appendChild(im)});bubble.appendChild(gallery)}
 if(text){const copy=document.createElement("div");copy.className='message-content';if(role==='assistant')renderAssistantMarkdown(text,copy);else copy.textContent=text;bubble.appendChild(copy)}
 wrap.appendChild(bubble);messages.appendChild(wrap);saveChatMessages();return{wrap,bubble};
}
let DD_CHAT_STORE="ddai_chat_messages_"+userId;
function saveChatMessages(){
 if(localStorage.getItem("ddai_device_connected")!=="yes")return;
 const saved=Array.from(messages.querySelectorAll(":scope > .message")).map(el=>({role:el.classList.contains("user")?"user":"assistant",text:el.querySelector(".message-content")?.textContent||""})).filter(x=>x.text);
 try{localStorage.setItem(DD_CHAT_STORE,JSON.stringify(saved.slice(-80)))}catch(e){console.warn("Could not save AUREX AI chat history",e)}
 persistCurrentSession();
}
function renderSavedChatHistory(){
 if(localStorage.getItem("ddai_device_connected")!=="yes")return;
 let saved=[];try{saved=JSON.parse(localStorage.getItem(DD_CHAT_STORE)||"[]")}catch{}
 if(!Array.isArray(saved)||!saved.length)return;
 messages.replaceChildren();welcomeNote.hidden=true;history=[];
 saved.forEach(item=>{if(!item||!['user','assistant'].includes(item.role)||typeof item.text!=="string")return;addMessage(item.role,item.text);if(item.role==="user")rememberSidebarChat(item.text);history.push({role:item.role,text:item.text})});
 history=history.slice(-12);
}
renderSavedChatHistory();
function addTyping(){const {wrap,bubble}=addMessage("assistant","");const typing=document.createElement("div");typing.className="typing";typing.innerHTML='<svg class="thinking-spinner" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="3" r="1.6"/><circle cx="18.36" cy="5.64" r="1.6"/><circle cx="21" cy="12" r="1.6"/><circle cx="18.36" cy="18.36" r="1.6"/><circle cx="12" cy="21" r="1.6"/><circle cx="5.64" cy="18.36" r="1.6"/><circle cx="3" cy="12" r="1.6"/><circle cx="5.64" cy="5.64" r="1.6"/></svg><span class="thinking-label">Thinking</span>';bubble.appendChild(typing);return wrap}
function addCopy(answer,parent){
 const tools=document.createElement("div");tools.className="answer-tools";
 const makeButton=(cls,label,svg)=>{const b=document.createElement("button");b.className=cls;b.type="button";b.setAttribute("aria-label",label);b.title=label;b.innerHTML=svg;return b};
 const icons={
  copy:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
  voice:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15 9a5 5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/></svg>',
  share:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  like:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zm0 0 5-8c2 0 3 1 3 3l-1 5h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg>',
  dislike:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2zm0 0 5 8c2 0 3-1 3-3l-1-5h5a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-2H7"/></svg>'
 };
 const copy=makeButton("copy-btn","Copy",icons.copy);
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(answer)}catch{const t=document.createElement("textarea");t.value=answer;document.body.appendChild(t);t.select();document.execCommand("copy");t.remove()}showCopiedToast()};
 const voice=makeButton("voice-btn","Read aloud",icons.voice);
 voice.onclick=()=>{if(!("speechSynthesis" in window))return;window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(answer);applyPreferredVoice(utterance,document.documentElement.lang||"en-IN");window.speechSynthesis.speak(utterance);voice.classList.add("is-active");utterance.onend=()=>voice.classList.remove("is-active")};
 const share=makeButton("share-btn","Share",icons.share);
 share.onclick=async()=>{try{if(navigator.share)await navigator.share({title:"AUREX AI USER",text:answer});else{await navigator.clipboard.writeText(answer);showCopiedToast()}}catch(e){if(e.name!=="AbortError")showActionToast("Unable to share")}};
 const like=makeButton("like-btn","Good response",icons.like);
 const dislike=makeButton("dislike-btn","Bad response",icons.dislike);
 like.onclick=()=>{like.classList.toggle("is-active");dislike.classList.remove("is-active")};
 dislike.onclick=()=>{dislike.classList.toggle("is-active");like.classList.remove("is-active")};
 tools.append(copy,voice,share);
 const editedFileName=parent.dataset.editedFileName||"";
 if(editedFileName){
  const download=document.createElement("button");download.className="download-edited-btn";download.type="button";download.textContent="↓  Download edited file";
  download.onclick=()=>{let output=answer.trim();const match=output.match(/^```[a-zA-Z0-9_-]*\\s*\\n([\\s\\S]*?)\\n```$/);if(match)output=match[1];const blob=new Blob([output+"\\n"],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="edited-"+editedFileName;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);download.textContent="✓  Downloaded"};
  tools.append(like,dislike,download);
 }else tools.append(like,dislike);
 parent.appendChild(tools);
}
function showActionToast(message){
 let toast=document.getElementById("ddActionToast");
 if(!toast){toast=document.createElement("div");toast.id="ddActionToast";toast.className="dd-action-toast";document.body.appendChild(toast)}
 toast.textContent=message;toast.classList.add("visible");
 clearTimeout(window.__ddToastTimer);window.__ddToastTimer=setTimeout(()=>toast.classList.remove("visible"),1900);
}
function showCopiedToast(){showActionToast("✓  Copied to Message")}

function resizeInput(){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,150)+"px"}
input.addEventListener("input",resizeInput);
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();form.requestSubmit()}});
function renderAttachments(){
 attachmentPreview.replaceChildren();attachmentPreview.hidden=!attachments.length;
 attachments.forEach((item,index)=>{
  const card=document.createElement("div");card.className="attachment-thumb";
  if(item.kind==="image"){const im=document.createElement("img");im.src=item.data;im.alt=item.name;card.appendChild(im)}
  else{const chip=document.createElement("div");chip.className="file-chip";chip.textContent="▤ "+item.name;card.appendChild(chip)}
  const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Remove attachment");
  remove.onclick=()=>{attachments.splice(index,1);renderAttachments()};card.append(card.lastChild,remove);attachmentPreview.appendChild(card);
 });
 if(attachments.some(a=>a.kind==="text")){
  const note=document.createElement("div");note.className="file-edit-hint";
  note.textContent="File attached · Tell AUREX AI what to edit, add, remove or fix";
  attachmentPreview.appendChild(note);
 }
}
attachBtn.addEventListener("click",()=>setAttachMenuOpen(attachMenu.hidden));
attachBackdrop.addEventListener("click",()=>setAttachMenuOpen(false));
document.addEventListener("click",e=>{if(!attachMenu.hidden&&!attachMenu.contains(e.target)&&e.target!==attachBtn&&!attachBtn.contains(e.target))setAttachMenuOpen(false)});
attachMenu.querySelectorAll("button[data-source]").forEach(btn=>btn.addEventListener("click",()=>{setAttachMenuOpen(false);document.getElementById(btn.dataset.source).click()}));
document.getElementById("attachSearchBtn").addEventListener("click",()=>{setAttachMenuOpen(false);const query=input.value.trim()||window.prompt("What would you like to search for?");if(query&&query.trim())window.open("https://www.google.com/search?q="+encodeURIComponent(query.trim()),"_blank","noopener,noreferrer");});

function readAsDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)})}
function readAsText(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||""));r.onerror=reject;r.readAsText(file)})}
async function optimizeImage(file){
 const source=await readAsDataURL(file);
 const img=await new Promise((resolve,reject)=>{const node=new Image();node.onload=()=>resolve(node);node.onerror=()=>reject(new Error("This image format could not be opened by the browser. Try JPG or PNG."));node.src=source});
 const maxSide=2400, scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
 let w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{alpha:false});
 let data="";
 for(let attempt=0;attempt<5;attempt++){
  canvas.width=w;canvas.height=h;ctx.fillStyle="#ffffff";ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
  const quality=[.88,.82,.76,.70,.64][attempt];data=canvas.toDataURL("image/jpeg",quality);
  if(data.length<=19*1024*1024)break;
  w=Math.max(600,Math.round(w*.78));h=Math.max(600,Math.round(h*.78));
 }
 if(data.length>19*1024*1024)throw new Error("This image is still too large after optimization. Please crop it and try again.");
 return data;
}
pickers.forEach(picker=>picker.addEventListener("change",async()=>{
 for(const file of Array.from(picker.files||[])){
  if(attachments.length>=8){alert("You can attach up to 8 files at once.");break}
  if(file.type.startsWith("image/")&&attachments.filter(a=>a.kind==="image").length>=3){alert("You can attach up to 3 images per message.");continue}
  if(file.type.startsWith("image/")){
   if(file.size>100*1024*1024){alert("This image is over 100 MB. Please choose a smaller original file.");continue}
   try{const data=await optimizeImage(file);attachments.push({kind:"image",name:file.name,data});}
   catch(e){alert(e.message||("Could not process "+file.name))}
  }else if(/\.(txt|md|csv|json)$/i.test(file.name)||file.type.startsWith("text/")){
   if(file.size>512*1024){alert("This text/code file is over 512 KB. Split it into smaller parts so AUREX AI can safely read and edit it.");continue}
   try{attachments.push({kind:"text",name:file.name,text:await readAsText(file)})}catch{alert("Could not read "+file.name)}
  }else{alert("Supported files: images and text/code files (TXT, MD, CSV, JSON, HTML, CSS, JS, Python and more).")}
 }
 picker.value="";renderAttachments();
}));
function cleanAnswer(value){
 return String(value||"").replace(/<\|[^|]*\|>/g,"").replace(/\[citation:\s*\d+\]/gi,"").replace(/\s+\[\d+\](?=\s|$)/g,"").replace(/[ \t]{2,}/g," ").replace(/\n{3,}/g,"\n\n").trim();
}
async function ask(question,images=[],fileEditName=""){
 if(busy||(!question.trim()&&!images.length&&!attachments.some(a=>a.kind==="text")))return;
 busy=true;welcomeNote.hidden=true;addMessage("user",question||"Please examine the attached image and answer helpfully.",images);rememberSidebarChat(question||"Image question");
 const typing=addTyping();sendBtn.disabled=true;attachBtn.disabled=true;input.disabled=true;
 const started=Date.now();
 
 try{
  let data={};
  let requestOk=true;
  {
    // All chat and uploaded-image understanding is handled by Meta Llama on the server.
    const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,history,images,userId})});
    data=await response.json();requestOk=response.ok;
  }
  const elapsed=Date.now()-started;if(elapsed<500)await new Promise(r=>setTimeout(r,500-elapsed));typing.remove();
  if(!requestOk){if(data.credits)renderCredits(data.credits);const errText=data.error||"Something went wrong. Please try again.";addMessage("assistant",errText);return errText}
  if(data.credits)renderCredits(data.credits);
  const answer=cleanAnswer(data.answer)||"I couldn't prepare a clear answer. Please try again.";
  const msg=addMessage("assistant",answer);if(fileEditName)msg.wrap.dataset.editedFileName=fileEditName;addCopy(answer,msg.wrap);
  history.push({role:"user",text:question||"Please inspect the attached image and answer."},{role:"assistant",text:answer});history=history.slice(-12);return answer;
 }catch(e){typing.remove();const errText="Could not reach the AUREX AI server. Check that the HTTPS link is current and both Termux sessions are running. Details: "+(e&&e.message?e.message:"Network request failed");addMessage("assistant",errText);return errText}
 finally{busy=false;sendBtn.disabled=false;attachBtn.disabled=false;input.disabled=false;input.focus();document.getElementById("chatArea").scrollIntoView({block:"end",behavior:"smooth"})}
}
form.addEventListener("submit",e=>{
 e.preventDefault();const typed=input.value.trim();const textFiles=attachments.filter(a=>a.kind==="text");
 const fileText=textFiles.map(a=>`\n\n[Attached file: ${a.name}]\n${a.text}`).join("");
 const textItems=attachments.filter(a=>a.kind==="text");
 const images=attachments.filter(a=>a.kind==="image").map(a=>a.data);
 const editIntent=/\b(edit|change|modify|update|add|remove|delete|rewrite|fix|replace|correct)\b|যোগ|বাদ|মুছে|পরিবর্তন|এডিট|ঠিক কর/i.test(typed);
 let question=typed+fileText;
 let outputName="";
 if(textItems.length&&editIntent){
   const names=textItems.map(a=>a.name).join(", ");
   question="FILE EDIT TASK. The user uploaded: "+names+". User's requested changes: "+typed+". Read the complete supplied file content below, apply only the requested changes, preserve its original file format and unrelated content, and return ONLY the complete edited file content. Do not add explanations, Markdown fences, or commentary.\n\n"+fileText;
   outputName=textItems[0].name;
 }
 if((!question.trim()&&!images.length)||busy)return;
 attachments=[];renderAttachments();input.value="";resizeInput();ask(question,images,outputName);
});

// Robot motion is handled by the single deviceorientation controller above.
function setVoiceStatus(status,transcript){voiceStatus.textContent=status;if(transcript!==undefined)voiceTranscript.textContent=transcript;}
function detectSpokenVoiceLanguage(text){
 const value=String(text||"");
 if(/[\u0980-\u09FF]/.test(value))return 1; // Bengali
 if(/[\u0900-\u097F]/.test(value))return 2; // Hindi/Devanagari
 return 0; // English/Latin fallback
}
function speakVoiceAnswer(text){
 if(!text)return;
 voiceOrb.classList.remove("listening","thinking","happy","excited","sad","angry","surprised","curious","sleepy","blushing");
 const moodText=String(text).toLowerCase();
 let faceMood="";
 if(/\b(wow|amazing|great|awesome|yay|wonderful|fantastic|খুব ভালো|দারুণ|বাহ)\b/.test(moodText))faceMood="excited";
 else if(/\b(sorry|sad|hurt|miss you|oh no|দুঃখিত|মন খারাপ)\b/.test(moodText))faceMood="sad";
 else if(/\b(angry|annoyed|stop that|রাগ|বিরক্ত)\b/.test(moodText))faceMood="angry";
 else if(/\b(what\?|really\?|hmm|interesting|কী বলো|সত্যি)\b/.test(moodText))faceMood="curious";
 if(faceMood)voiceOrb.classList.add(faceMood);
 voiceOrb.classList.add("speaking");
 setVoiceStatus("AUREX AI replied",text);
 if("speechSynthesis" in window){
  try{
   window.speechSynthesis.cancel();
   const utterance=new SpeechSynthesisUtterance(text);
   applyPreferredVoice(utterance,voiceLanguages[voiceLanguageIndex].code);
   utterance.rate=1.04; utterance.pitch=1.16;
   if(faceMood==="sad"){utterance.pitch=.88;utterance.rate=.94;}
   else if(faceMood==="excited"){utterance.pitch=1.22;utterance.rate=1.04;}
   else if(faceMood==="angry"){utterance.pitch=.82;utterance.rate=.96;}
   voiceSpeaking=true;
   voiceOrb.classList.add("speaking");
   utterance.onend=()=>{
    voiceSpeaking=false;
    voiceOrb.classList.remove("speaking","sad","excited","angry","curious");
    if(voiceActive&&!voiceMuted&&!voicePaused)setTimeout(()=>{if(voiceActive&&!voiceMuted&&!voicePaused)startVoiceRecognition()},650);
   };
   utterance.onerror=()=>{
    voiceSpeaking=false;
    voiceOrb.classList.remove("speaking","sad","excited","angry","curious");
    if(voiceActive&&!voiceMuted&&!voicePaused)setTimeout(()=>{if(voiceActive&&!voiceMuted&&!voicePaused)startVoiceRecognition()},650);
   };
   utterance.onstart=()=>{voiceSpeaking=true;voiceOrb.classList.add("speaking");setVoiceStatus("AUREX AI is speaking…",text);};
   try{window.speechSynthesis.resume();}catch(_){}
   window.speechSynthesis.speak(utterance);
   return;
  }catch(error){voiceSpeaking=false;voiceOrb.classList.remove("speaking");setVoiceStatus("Voice playback unavailable","Tap the microphone once and try again.");}
 }
 if(voiceActive&&!voiceMuted&&!voicePaused)setTimeout(()=>{if(voiceActive&&!voiceMuted&&!voicePaused)startVoiceRecognition()},900);
}
function stopVoiceRecognition(){if(voiceRecognition){try{voiceRecognition.onend=null;voiceRecognition.stop()}catch{}voiceRecognition=null}}
function startVoiceRecognition(){if(!voiceActive||voiceMuted)return;startRobotIdle();if(!SpeechRecognition){setVoiceStatus("Voice input is not supported","Please open this app in the latest Chrome browser on Android.");return}stopVoiceRecognition();const recognition=new SpeechRecognition();voiceRecognition=recognition;recognition.lang=voiceLanguages[voiceLanguageIndex].code;recognition.continuous=false;recognition.interimResults=true;recognition.maxAlternatives=1;let finalText="";recognition.onstart=()=>{voiceOrb.classList.remove("thinking","speaking","happy","excited","sad","angry","surprised","curious");voiceOrb.classList.add("listening");setVoiceStatus("Listening…","Speak naturally. AUREX AI is listening.")};recognition.onresult=event=>{let interim="";for(let i=event.resultIndex;i<event.results.length;i++){const text=event.results[i][0].transcript;if(event.results[i].isFinal)finalText+=text;else interim+=text}voiceTranscript.textContent=(finalText+" "+interim).trim()};recognition.onerror=event=>{voiceOrb.classList.remove("listening");if(event.error==="not-allowed"||event.error==="service-not-allowed"){setVoiceStatus("Microphone permission needed","Allow microphone access in Chrome site settings, then tap the mic again.")}else if(event.error!=="no-speech"&&event.error!=="aborted"){setVoiceStatus("Voice input unavailable",event.error)}};recognition.onend=async()=>{voiceOrb.classList.remove("listening");voiceRecognition=null;const spoken=finalText.trim();if(!voiceActive||voiceMuted||voicePaused)return;if(spoken){voiceLanguageIndex=detectSpokenVoiceLanguage(spoken);voiceLanguageBtn.textContent=voiceLanguages[voiceLanguageIndex].label+" · CHANGE";
const angryCommand=/(\bangry\b|\bget angry\b|show anger|be angry|রাগ দেখাও|রেগে যাও|রাগ করো|তুমি রাগ কর|রাগী হও|गुस्सा दिखाओ|गुस्सा हो|नाराज़ हो)/i.test(spoken);
if(angryCommand){robotReact("angry","Hmph!","I'm a little grumpy now!","Hmph! I'm angry! Don't tease me like that!",.78,.9);return}
const danceCommand=/(\bdance\b|\bdance for me\b|\bmove\b|\bshow me some moves\b|নাচ|নাচো|নাচ কর|নাচতে থাক|নাচ দেখাও|নাচতে বলছি|নাচ শুরু কর|নাচ দেখাও তো|नाच|नाचो|डांस)/i.test(spoken);
if(danceCommand){voiceOrb.classList.add("dancing");setVoiceStatus("Dance mode ✨","চলো, একসঙ্গে একটু নাচি!");const danceReply=voiceLanguageIndex===0?"Let's dance!":voiceLanguageIndex===2?"चलो, नाचते हैं!":"চলো, নাচি!";speakVoiceAnswer(danceReply);setTimeout(()=>voiceOrb.classList.remove("dancing"),6500);return}
voiceOrb.classList.remove("listening","speaking");voiceOrb.classList.add("thinking");setVoiceStatus("Thinking…",spoken);const answer=await ask("You are AUREX, my expressive robot companion. Respond like a warm, playful, emotionally attentive conversation partner. Understand the feeling behind what I say, show empathy, use gentle humor when fitting, and continue the conversation naturally. Speak in the same language I used; do not translate unless asked. Never claim literal human feelings or experiences. User said: "+spoken);if(voiceActive&&answer)speakVoiceAnswer(answer)}else if(voiceActive&&!voiceSpeaking){setVoiceStatus("Ready to listen","I'm still here. Say something when you're ready!");setTimeout(()=>{if(voiceActive&&!voiceMuted&&!voicePaused&&!voiceSpeaking&&!voiceRecognition)startVoiceRecognition()},1300)}};try{recognition.start()}catch(error){voiceRecognition=null;setVoiceStatus("Could not start microphone","Please try tapping the microphone again.")}}
function hideVoiceWelcome(){
  if(!voiceWelcome)return;
  voiceWelcome.hidden=true;
  voiceWelcome.setAttribute("hidden","");
  ["display","visibility","opacity","pointer-events","position","inset","z-index"].forEach(prop=>voiceWelcome.style.removeProperty(prop));
}
function openVoiceAssistant(){
 if(!voiceScreen)return;
 // The voice panel originally lives inside the onboarding carousel. Move it to
 // the document layer when opened from chat so the panel can actually appear.
 if(voiceScreen.parentElement!==document.body)document.body.appendChild(voiceScreen);
 voiceScreen.hidden=false;
 voiceScreen.setAttribute("aria-hidden","false");
 document.body.classList.add("voice-open");
 voiceActive=true;voiceMuted=false;voicePaused=false;startRobotIdle();startRobotMusicListener();
 voiceMuteBtn.classList.remove("muted","voice-hot");
 voicePauseBtn.classList.remove("voice-hot");
 voicePauseBtn.textContent="Ⅱ";
 voicePauseBtn.setAttribute("aria-label","Pause voice assistant");
 voiceMuteBtn.setAttribute("aria-label","Listening microphone");
 if(!SpeechRecognition){setVoiceStatus("Voice input not supported","Use the latest Chrome browser on Android for speech recognition.")}
 else{setVoiceStatus("Connecting…","AUREX AI voice assistant is starting.");startVoiceRecognition()}
}
function closeVoiceAssistant(){stopRobotIdle();stopRobotMusicListener();
 voiceActive=false;voicePaused=false;voiceMuted=false;
 stopVoiceRecognition();
 if("speechSynthesis" in window)window.speechSynthesis.cancel();
 voiceSpeaking=false;
 voiceOrb.classList.remove("listening","speaking");
 voiceScreen.hidden=true;
 voiceScreen.setAttribute("aria-hidden","true");
 document.body.classList.remove("voice-open");
 setVoiceStatus("Voice assistant paused","Tap the microphone to speak again.");
}
voiceLaunchBtn.addEventListener("click",openVoiceAssistant);
sendBtn.addEventListener("click",event=>{
 if(!input.value.trim()){
  event.preventDefault();
  event.stopPropagation();
  openVoiceAssistant();
 }
});
function finishOnboarding(){
  // Start New Chat must open the chat directly and complete the first-run device gate.
  // The onboarding and device-connect overlays otherwise remain above the composer on mobile.
  hideVoiceWelcome();
  if(voiceScreen){voiceScreen.hidden=true;voiceScreen.setAttribute("aria-hidden","true");}
  document.body.classList.remove("voice-open");
  if(typeof closeSidebar==="function")closeSidebar();
  if(typeof setAttachMenuOpen==="function")setAttachMenuOpen(false);
  history=[];
  if(messages)messages.replaceChildren();
  if(welcomeNote)welcomeNote.hidden=true;
  if(input){input.value="";input.disabled=false;input.focus();}
  if(typeof resizeInput==="function")resizeInput();
  const chatArea=document.getElementById("chatArea");
  if(chatArea)chatArea.scrollTop=0;
  requestAnimationFrame(()=>{
    const composer=document.getElementById("composer");
    if(composer)composer.scrollIntoView({block:"end",behavior:"smooth"});
    if(input)input.focus({preventScroll:true});
  });
}
// After any successful Firebase sign-in, remove first-run overlays so the chat is immediately usable.
window.addEventListener("ddai-auth-ready",(event)=>{
  try{localStorage.setItem("ddai_device_connected","yes");}catch(_){}
  const account=event.detail||{};
  // Keep chat history attached to the authenticated Firebase account, not a random device ID.
  if(account.uid){
    userId=String(account.uid).replace(/[^a-zA-Z0-9_-]/g,"_");
    DD_CHAT_STORE="ddai_chat_messages_"+userId;
    try{localStorage.setItem("ddai_user_id",userId);}catch(_){}
    if(account.email) localStorage.setItem("ddai_account_email",account.email);
    if(account.displayName) localStorage.setItem("ddai_account_name",account.displayName);
    renderSavedChatHistory();
    refreshCredits();
  }
  const shownName=account.displayName||account.email||"AUREX AI USER";
  const nameNode=document.getElementById("profileAccountName");
  const emailNode=document.getElementById("profileAccountEmail");
  const sidebarName=document.getElementById("sidebarAccountName");
  if(nameNode)nameNode.textContent=shownName;
  if(emailNode)emailNode.textContent=account.email||"Signed in account";
  if(sidebarName)sidebarName.textContent=shownName;
  const sideProfileName=document.getElementById("sidebarProfileName"),sideProfileEmail=document.getElementById("sidebarProfileEmail"),sideProfileAvatar=document.getElementById("sidebarProfileAvatar"),sideUsername=document.getElementById("sidebarProfileUsername");
  if(sideProfileName)sideProfileName.textContent=shownName;
  if(sideProfileEmail)sideProfileEmail.textContent=account.email||"Signed in account";
  if(sideUsername)sideUsername.textContent="@"+(shownName.split("@")[0].replace(/[^a-z0-9_]/gi,"").toLowerCase()||"user");
  if(sideProfileAvatar&&account.photoURL){sideProfileAvatar.src=account.photoURL;sideProfileAvatar.referrerPolicy="no-referrer";}
  const avatar=account.photoURL||"";
  if(sideProfileAvatar&&avatar){sideProfileAvatar.src=avatar;sideProfileAvatar.referrerPolicy="no-referrer";}
  const avatarNode=document.getElementById("profileAccountAvatar");
  if(avatarNode&&avatar){avatarNode.src=avatar;avatarNode.referrerPolicy="no-referrer";}
  try{localStorage.setItem("ddai_device_connected","yes");}catch(e){console.warn("Could not save session state",e)}
  document.body.classList.remove("device-connect-open");
  // Skip the old voice onboarding after login; open the chat directly.
  if(voiceWelcome){voiceWelcome.hidden=true;voiceWelcome.setAttribute("hidden","");voiceWelcome.style.display="none";}
  if(voiceScreen){voiceScreen.hidden=true;voiceScreen.setAttribute("aria-hidden","true");}
  document.body.classList.remove("voice-open");
  const gate=document.getElementById("ddaiAuthGate");
  if(gate){gate.hidden=true;gate.style.display="none";}
  if(input){input.disabled=false;}
  if(sendBtn){sendBtn.disabled=false;}
});
if(startNewChatVoice)startNewChatVoice.addEventListener("click",event=>{event.preventDefault();finishOnboarding();});
if(voiceWelcomeClose)voiceWelcomeClose.addEventListener("click",event=>{event.preventDefault();finishOnboarding();});
if(voiceCloseBtn)voiceCloseBtn.addEventListener("click",closeVoiceAssistant);
voiceEndBtn.addEventListener("click",()=>{
 voiceMuted=true;voicePaused=false;stopVoiceRecognition();
 if("speechSynthesis" in window)window.speechSynthesis.cancel();
 voiceSpeaking=false;voiceOrb.classList.remove("listening","speaking");
 voiceMuteBtn.classList.add("muted");
 setVoiceStatus("Microphone paused","Tap the microphone or waveform to listen again.");
});
if(voiceCallEndBtn)voiceCallEndBtn.addEventListener("click",()=>{
 closeVoiceAssistant();
 // End the call and reveal the existing chat without clearing conversation history.
 hideVoiceWelcome();
 document.body.classList.remove("voice-open","device-connect-open","profile-open");
 if(profileScreen){profileScreen.hidden=true;profileScreen.setAttribute("aria-hidden","true");}
 const authGate=document.getElementById("ddaiAuthGate");
 if(authGate){authGate.hidden=true;authGate.style.display="none";}
 if(input){input.disabled=false;input.focus({preventScroll:true});}
 if(sendBtn)sendBtn.disabled=false;
 const chatArea=document.getElementById("chatArea");
 if(chatArea)chatArea.scrollTop=chatArea.scrollHeight;
});
voicePauseBtn.addEventListener("click",()=>{if(!voiceActive)return;voicePaused=!voicePaused;if(voicePaused){voicePauseBtn.classList.add("voice-hot");voiceMuteBtn.classList.remove("voice-hot");stopVoiceRecognition();voicePauseBtn.textContent="▶";voicePauseBtn.setAttribute("aria-label","Resume voice assistant");voiceOrb.classList.remove("listening");setVoiceStatus("Paused","Tap play to continue the voice assistant.")}else{voiceActive=true;voicePauseBtn.classList.remove("voice-hot");voicePauseBtn.textContent="Ⅱ";voicePauseBtn.setAttribute("aria-label","Pause voice assistant");setVoiceStatus("Listening…","Speak naturally. AUREX AI is listening.");startVoiceRecognition()}});
voiceMuteBtn.addEventListener("click",()=>{voiceActive=true;voiceMuted=false;voicePaused=false;startRobotIdle();startRobotMusicListener();voiceMuteBtn.classList.add("voice-hot");voicePauseBtn.classList.remove("voice-hot");voiceMuteBtn.setAttribute("aria-label","Listening microphone");setVoiceStatus("Listening…","Keep speaking. AUREX AI is listening.");startVoiceRecognition()});
voiceOrb.addEventListener("pointerdown",event=>{
 const img=voiceOrb.querySelector(".voice-robot-img"),rect=(img||voiceOrb).getBoundingClientRect();
 const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
 robotLastInteraction=Date.now();
 if(y>=0&&y<.56&&x>.12&&x<.9){
  const now=Date.now();
  if(now-robotTapAt<520){robotReact("surprised","Oh!","Whoa! You surprised me!","Whoa! That surprised me! Do it again!",1.34,1.08);robotTapAt=0;}
  else{robotTapAt=now;robotReact("happy","Purr…","Mmm, I like head pats!","Aww! I love gentle head pats! Thank you, friend!",1.28,1.02);}
 }else if(y>=.56&&y<.9){
  robotReact("laughing","Hee hee!","Hee hee! That tickles!","Hee hee! That tickles! Stop, I can't stop giggling!",1.48,1.1);
 }else{
  robotReact("angry","Hey!","Hey! Don't poke my feet!","Hey! My feet! That's not fair!",.82,.94);
 }
},{passive:true});
voiceOrb.addEventListener("click",()=>{if(robotTouchHandled)return;voiceActive=true;voiceMuted=false;voicePaused=false;startRobotIdle();voiceMuteBtn.classList.remove("muted");setVoiceStatus("Listening…","Speak naturally. AUREX AI is listening.");startVoiceRecognition()});
voiceOrb.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();voiceOrb.click()}});
voiceLanguageBtn.addEventListener("click",()=>{voiceLanguageIndex=(voiceLanguageIndex+1)%voiceLanguages.length;voiceLanguageBtn.textContent=voiceLanguages[voiceLanguageIndex].label+" · CHANGE";setVoiceStatus("Language changed","Speak in "+voiceLanguages[voiceLanguageIndex].label+".")});
document.getElementById("voiceMenuBtn")?.addEventListener("click",()=>voiceLanguageBtn.click());
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!attachMenu.hidden)setAttachMenuOpen(false);if(event.key==="Escape"&&!voiceScreen.hidden)closeVoiceAssistant()});

async function loadOwnerBans(){
 const response=await fetch("/api/owner/bans",{headers:{Authorization:"Bearer "+ownerToken}});
 if(!response.ok){ownerToken="";throw new Error("Owner session expired. Please sign in again.")}
 const data=await response.json();const users=data.users||[];
 ownerPanel.querySelector(".owner-count").textContent=String(users.length);
 const list=ownerPanel.querySelector(".banned-list");list.replaceChildren();
 if(!users.length){const empty=document.createElement("div");empty.className="owner-empty";empty.textContent="No currently banned users. Your community is clear.";list.appendChild(empty);return}
 users.forEach(user=>{const card=document.createElement("article");card.className="banned-user";
 const meta=document.createElement("div");meta.className="banned-meta";
 const id=document.createElement("div");id.className="banned-id";id.textContent="USER · "+user.userId;
 const reason=document.createElement("div");reason.className="banned-reason";reason.textContent=user.reason;
 const time=document.createElement("div");time.className="banned-time";time.textContent="BAN EXPIRES · "+new Date(user.until).toLocaleString();meta.append(id,reason,time);
 const btn=document.createElement("button");btn.className="unban-btn";btn.type="button";btn.textContent="UNBAN USER";
 btn.addEventListener("click",async()=>{btn.disabled=true;btn.textContent="WORKING…";try{const r=await fetch("/api/owner/unban",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+ownerToken},body:JSON.stringify({id:user.id})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not unban user.");card.remove();const count=ownerPanel.querySelector(".owner-count");count.textContent=String(Math.max(0,Number(count.textContent)-1));if(!list.children.length){const empty=document.createElement("div");empty.className="owner-empty";empty.textContent="No currently banned users. Your community is clear.";list.appendChild(empty)}showOwnerMessage("User successfully unbanned. A notification has been sent.");}catch(e){showOwnerMessage(e.message);btn.disabled=false;btn.textContent="UNBAN USER"}});
 card.append(meta,btn);list.appendChild(card);
 });
}
function showOwnerMessage(message){const el=ownerPanel.querySelector(".owner-message");if(el)el.textContent=message}


function showProfileDialog(title,body,actions=[]){
 let modal=document.getElementById("profileDialog");
 if(!modal){modal=document.createElement("div");modal.id="profileDialog";modal.className="profile-dialog";modal.innerHTML='<div class="profile-dialog-card" role="dialog" aria-modal="true"><button class="profile-dialog-close" type="button" aria-label="Close">×</button><div class="profile-dialog-kicker">AUREX AI USER · ACCOUNT CENTER</div><h2 class="profile-dialog-title"></h2><div class="profile-dialog-body"></div><div class="profile-dialog-actions"></div></div>';document.body.appendChild(modal);modal.querySelector(".profile-dialog-close").addEventListener("click",()=>modal.remove());modal.addEventListener("click",e=>{if(e.target===modal)modal.remove()})}
 modal.querySelector(".profile-dialog-title").textContent=title;
 modal.querySelector(".profile-dialog-body").textContent=body;
 const area=modal.querySelector(".profile-dialog-actions");area.replaceChildren();
 actions.forEach(action=>{const b=document.createElement("button");b.type="button";b.className="profile-dialog-action";b.textContent=action.label;b.addEventListener("click",()=>{action.run();if(action.close!==false)modal.remove()});area.appendChild(b)});
 modal.hidden=false;
}
function handleProfileAction(action){
 if(action==="email"){
  const current=localStorage.getItem("ddai_email")||"";
  const value=prompt("Add an email address (stored only in this browser):",current);if(value===null)return;
  if(value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){showProfileDialog("Check your email","Please enter a valid email address.");return}
  if(value)localStorage.setItem("ddai_email",value);else localStorage.removeItem("ddai_email");
  showProfileDialog("Email updated",value?"Your email preference is saved on this device.":"Your saved email was cleared.");
 }else if(action==="age"){
  showProfileDialog("Age information","This demo does not collect identity documents or date of birth. Age verification is not connected, so no verification status can be issued.");
 }else if(action==="subscription"||action==="premium"){
  showProfileDialog("Llama AI experience","AUREX AI uses Meta Llama 4 Scout for chat and image understanding. There is no app-side daily message counter; provider availability, usage limits and charges may still apply.");
 }else if(action==="notifications"){
  const enabled=localStorage.getItem("ddai_notifications")!=="off";localStorage.setItem("ddai_notifications",enabled?"off":"on");
  showProfileDialog("Notifications",enabled?"Notifications are now turned off for this browser.":"Notifications are now turned on for this browser.");
 }else if(action==="voice"){
  closeProfile();openVoiceAssistant();
 }else if(action==="privacy"){
  showProfileDialog("Privacy & security","Your conversations are saved in this browser under your signed-in account ID. They remain on this device after logout and return when the same account signs in again. They are not cloud-synced across different devices. Do not share your API key in chat.");
 }else if(action==="history"){
  const count=messages.querySelectorAll(".message").length;
  showProfileDialog("Chat history",`This session contains ${count} message bubbles. Conversations are saved locally for this signed-in account on this device. They are not cloud-synced across devices.`,[{label:"Clear this session",run:()=>{messages.replaceChildren();history=[];welcomeNote.hidden=false;showProfileDialog("Session cleared","This page's visible conversation has been cleared.")}},{label:"Close",run:()=>{},close:true}]);
 }
}
document.querySelectorAll(".profile-row[data-profile-action]").forEach(row=>row.addEventListener("click",()=>handleProfileAction(row.dataset.profileAction)));

function openProfile(){profileScreen.hidden=false;profileScreen.setAttribute("aria-hidden","false");document.body.classList.add("profile-open");}
function closeProfile(){profileScreen.hidden=true;profileScreen.setAttribute("aria-hidden","true");document.body.classList.remove("profile-open");}
profileBtn.addEventListener("click",openProfile);profileBack.addEventListener("click",closeProfile);
ownerBtn.addEventListener("click",async()=>{
 if(ownerToken){ownerPanel.hidden=!ownerPanel.hidden;return}
 const password=window.prompt("OWNER AUTHENTICATION\nEnter your private access password:");if(password===null)return;
 try{const r=await fetch("/api/owner/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Access denied.");ownerToken=d.token;
 ownerPanel.innerHTML='<div class="owner-head"><div><div class="owner-kicker">SECURE CONTROL CENTER</div><div class="owner-title">OWNER PROFILE</div><div class="owner-subtitle">PRIVATE COMMUNITY MANAGEMENT</div></div><button class="owner-close" type="button">CLOSE</button></div><div class="owner-stats"><div class="owner-stat"><strong class="owner-count">0</strong><span>ACTIVE BANS</span></div><div class="owner-stat"><strong>24H</strong><span>MODERATION POLICY</span></div></div><div class="owner-head"><div class="owner-kicker">BANNED USERS DIRECTORY</div><button class="owner-refresh" type="button">↻ REFRESH</button></div><div class="owner-message" aria-live="polite"></div><div class="banned-list"></div>';
 ownerPanel.querySelector(".owner-close").addEventListener("click",()=>{ownerPanel.hidden=true});ownerPanel.querySelector(".owner-refresh").addEventListener("click",()=>loadOwnerBans().catch(e=>showOwnerMessage(e.message)));
 ownerPanel.hidden=false;await loadOwnerBans();ownerPanel.scrollIntoView({behavior:"smooth",block:"start"});
 }catch(e){alert(e.message)}
});

// Device logout: disconnect this browser while keeping other saved preferences/data intact.
const profileLogoutBtn=document.getElementById("profileLogoutBtn");
if(profileLogoutBtn){
 profileLogoutBtn.addEventListener("click",async()=>{
  if(!window.confirm("Log out from this device? Your conversations will stay saved to this account.")) return;
  try{if(window.DDAuth?.signOut)await window.DDAuth.signOut();}catch(error){console.warn("Firebase sign-out:",error);alert("Could not sign out. Please try again.");return;}
  // Preserve account chat history so it returns after the same account signs in again.
  localStorage.removeItem("ddai_device_connected");
  history=[];
  if(messages) messages.replaceChildren();
  if(sidebarHistory) sidebarHistory.innerHTML='<div class="sidebar-empty">Your recent chats will appear here.</div>';
  window.location.reload();
 });
}
