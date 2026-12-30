import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import {W,H,R,DT,WALLS,BUMPERS,POSTS,TARGETS,FLIPS,create,step} from './flipper-kern.js';
const supabase=createClient('https://ipvgikposcbwpbwehpbw.supabase.co','sb_publishable_9_cje1CsYa1WjgByeiLolQ_tablDBPZ');
const $=id=>document.getElementById(id),canvas=$('board'),ctx=canvas.getContext('2d'),fmt=n=>Number(n||0).toLocaleString('de-DE');
let session=null,s=create(1),partie=null,active=false,paused=false,busy=false,pending=false,inputs=[],lastMask=0,keys=0,pointers=new Map(),lastTime=0,acc=0,msgUntil=0,rankLoaded=false,authEpoch=0;
let ac=null,sound=true,flashUntil=0,flashType="";
try{sound=localStorage.getItem('gerstengruss-ton-v1')!=='aus';}catch{}
if(window.gerstengrussTon)sound=window.gerstengrussTon.enabled();
function unlock(){if(!sound)return;try{ac??=new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume().catch(()=>{});}catch{}}
function fx(type){if(!sound||!ac||ac.state!=='running')return;try{
 const config={launch:[150,65,.14],flip:[180,90,.045],bumper:[620,310,.08],target:[880,440,.11],sling:[260,110,.06],jackpot:[1100,260,.28],multi:[850,220,.25],extra:[1250,600,.22],drain:[170,55,.18]}[type];if(!config)return;
 const [hi,lo,d]=config,o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
 o.type=['flip','launch','sling','drain'].includes(type)?'triangle':'sine';o.frequency.setValueAtTime(hi,t);o.frequency.exponentialRampToValueAtTime(lo,t+d);g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d);
}catch{}}
function soundLabel(){ $('sound').textContent=sound?'🔊 Ton':'🔇 Ton'; $('sound').setAttribute('aria-pressed',String(sound)); }
if(window.gerstengrussTon){$('sound').setAttribute('data-gg-ton','');window.gerstengrussTon.subscribe(value=>{sound=value;soundLabel();if(value)unlock();});}
else $('sound').onclick=()=>{sound=!sound;try{localStorage.setItem('gerstengruss-ton-v1',sound?'an':'aus');}catch{}soundLabel();unlock();};
soundLabel();
function msg(t,d=0){$('message').textContent=t;msgUntil=d?performance.now()+d:0;}
function text(x,y,t,size,color,weight='700',align='center'){ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.fillText(t,x,y);}
function line(x1,y1,x2,y2,c,w){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.stroke();}
function circle(x,y,r,c,stroke=null,w=1){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}}
function poly(points,fill,stroke=null,w=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}}
function gradient(x,y,r,cols){const g=ctx.createRadialGradient(x-r*.28,y-r*.35,0,x,y,r);cols.forEach(([p,c])=>g.addColorStop(p,c));return g;}
function rect(x,y,w,h,fill,stroke=null){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);if(stroke){ctx.strokeStyle=stroke;ctx.strokeRect(x,y,w,h);}}
function draw(){
 const t=s.tick/120;ctx.clearRect(0,0,W,H);const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#1b3842');bg.addColorStop(.45,'#0b1725');bg.addColorStop(1,'#122d36');rect(0,0,W,H,bg);
 // Original industrial playfield: engraved traces, rivets, a robot head and mechanical modules.
 ctx.save();ctx.globalAlpha=.5;for(let i=0;i<24;i++){let x=i*23;line(x,20,x,780,'#314450',1);line(10,30+i*32,460,30+i*32,'#314450',1);}ctx.restore();
 for(let side of [0,1]){let x=side?385:50,d=side?-1:1;for(let i=0;i<5;i++){let y=165+i*74;line(x,y,x+d*65,y,'#266377',2);line(x+d*65,y,x+d*86,y+18,'#266377',2);circle(x,y,3,'#e1ac5c');}}
 // Robot illustration, deliberately printed below the collision surfaces.
 poly([[160,345],[197,326],[245,326],[282,345],[302,383],[284,466],[246,489],[197,489],[158,462],[142,383]],'#1b3240','#4f7b90',3);
 poly([[160,365],[190,343],[251,343],[282,367],[272,417],[253,444],[191,444],[170,417]],'#42616c','#7198a4',2);
 poly([[171,374],[217,391],[269,374],[265,405],[218,423],[177,404]],'#07131c','#8ab7c4',2);
 for(let x of [193,247]){ctx.shadowBlur=15;ctx.shadowColor='#36f0ff';circle(x,393,9,'#52eaff');ctx.shadowBlur=0;circle(x,393,3,'#e6ffff');}
 for(let i=0;i<7;i++)rect(187+i*10,439,5,21,'#8a9ba1');
 poly([[153,465],[190,486],[197,512],[168,544],[139,531]],'#314a57','#557481',2);poly([[286,465],[250,486],[243,512],[272,544],[301,531]],'#314a57','#557481',2);
 text(220,555,'SYSTEMKERN',14,'#5e91a4','800');text(220,578,'M E C H A   /   0 1',10,'#4e7281');
 // Mechanical bumper plates.
 BUMPERS.forEach(([x,y,r],j)=>{circle(x,y,r+7,'#09131d','#5792a6',2);circle(x,y,r,gradient(x,y,r,[[0,'#e2eef2'],[.24,'#7d9bac'],[.7,'#36545e'],[1,'#10252b']]),'#93b1be',2);
  ctx.shadowBlur=performance.now()<flashUntil&&flashType==='bumper'?25:10;ctx.shadowColor=j===2?'#f8bc52':'#01e4ff';circle(x,y,r*.61,'#19343e',j===2?'#ffcd76':'#59dff5',5);ctx.shadowBlur=0;circle(x,y,r*.33,'#0b2430');text(x,y+5,j===2?'AI':'0'+(j+1),14,j===2?'#ffd88a':'#b8f5ff');});
 TARGETS.forEach(([x,y],j)=>{let lit=s.targets[j];ctx.shadowBlur=lit?18:5;ctx.shadowColor=lit?'#49ffab':'#ffb34e';circle(x,y,15,lit?'#4afaab':'#603b24',lit?'#caffc9':'#eec576',3);ctx.shadowBlur=0;text(x,y+4,String(j+1),12,lit?'#103f2f':'#ffe6b4');});
 text(220,61,'M A S C H I N E N - M O D U L E',12,'#ffc877');text(220,153,'4 MODULE = JACKPOT',13,'#c7e9ef');
 // Rails and slingshots use exact physics geometry.
 for(const [x1,y1,x2,y2] of WALLS){line(x1,y1,x2,y2,'#071219',12);line(x1,y1,x2,y2,'#718b97',7);line(x1,y1,x2,y2,'#bed2d9',2);}
 for(const [x,y,r] of POSTS){circle(x,y,r+1,'#0b1b25','#59a1b7',2);circle(x,y,r*.45,'#a8c9d4');}
 poly([[108,505],[145,572],[104,550]],'#522b42','#e377a2',2);poly([[331,505],[294,572],[335,550]],'#522b42','#e377a2',2);
 text(121,550,'↗',20,'#ffb5cd');text(318,550,'↖',20,'#ffb5cd');
 // Flippers with actual pivot/angle and a drain opening.
 FLIPS.forEach((f,i)=>{const a=s.angles[i],x=f.x+Math.cos(a)*77,y=f.y+Math.sin(a)*77;line(f.x,f.y,x,y,'#0b1018',22);line(f.x,f.y,x,y,'#b66a24',17);line(f.x,f.y,x,y,'#fbd17d',11);line(f.x,f.y,x,y,'#fff0c0',3);circle(f.x,f.y,8,'#38515a','#b9d1da',2);});
 rect(211,730,58,50,'#070d14','#364650');text(240,752,'ABLAUF',10,'#6d8795');
 // Plunger lane with spring and charge meter.
 rect(429,711,27,42,'#11222e','#506c7a');for(let i=0;i<7;i++)line(432,716+i*5,453,719+i*5,'#b7c3c4',2);
 rect(431,758,24,10,'#10202a','#77989e');rect(432,759,22*s.charge,8,'#ffc55d');text(441,686,'▲',16,'#e9c67b');
 if(performance.now()<flashUntil&&['jackpot','multi','extra'].includes(flashType)){ctx.save();ctx.globalAlpha=.7;ctx.strokeStyle='#ffdc8d';ctx.lineWidth=7;ctx.strokeRect(7,7,466,766);ctx.restore();text(240,602,flashType==='extra'?'EXTRA-KUGEL!':flashType==='multi'?'MULTIBALL!':'JACKPOT!',24,'#ffe792','900');}
 for(const b of s.balls.concat(s.ready&&!s.ended?[{x:442,y:700}]:[])){
  circle(b.x+3,b.y+4,R+2,'#0008');circle(b.x,b.y,R,gradient(b.x,b.y,R,[[0,'#fff'],[.26,'#d7eaf1'],[.6,'#849ca9'],[.88,'#374f5d'],[1,'#d0e0e5']]),'#e5f7fb',.8);circle(b.x-2,b.y-3,2,'#fff');
 }
 $('score').textContent=fmt(s.score);$('lives').textContent=s.remaining;$('multi').textContent=s.level+'×';
}
function mask(){let m=keys;for(const bit of pointers.values())m|=bit;return m;}
function controls(){const m=mask();for(const [id,b] of [['left',1],['right',2],['launch',4]])$(id).classList.toggle('active',!!(m&b));}
function release(){keys=0;pointers.clear();controls();}
function setButton(id,bit){let el=$(id);el.addEventListener('pointerdown',e=>{e.preventDefault();if(!active||paused||busy)return;unlock();try{el.setPointerCapture(e.pointerId);}catch{}pointers.set(e.pointerId,bit);controls();});for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,e=>{if(pointers.has(e.pointerId)){pointers.delete(e.pointerId);controls();}});}
setButton('left',1);setButton('right',2);setButton('launch',4);
const keymap={ArrowLeft:1,a:1,A:1,ArrowRight:2,d:2,D:2,' ':4};
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement)return;if(e.key==='Escape'&&active){e.preventDefault();togglePause();return;}const bit=keymap[e.key];if(bit&&active&&!paused){e.preventDefault();unlock();keys|=bit;controls();}});
window.addEventListener('keyup',e=>{const bit=keymap[e.key];if(bit){keys&=~bit;controls();}});
function overlay(title,body,button,enabled=true){$('overlay-title').textContent=title;$('overlay-text').textContent=body;$('start').textContent=button;$('start').disabled=!enabled;$('overlay').hidden=false;}
function buttons(){ $('pause').disabled=!active||busy;$('pause').textContent=paused?'Weiter':'Pause';$('abort').disabled=!active||busy;$('retry').hidden=!pending;$('start').disabled=busy||!session||pending;}
function togglePause(){if(!active||busy)return;paused=!paused;release();acc=0;if(paused)overlay('Pause','Der Automat wartet auf dich.','Weiterspielen');else{$('overlay').hidden=true;unlock();}buttons();}
$('pause').onclick=togglePause;
window.addEventListener('blur',()=>{if(active&&!paused)togglePause();release();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active&&!paused)togglePause();});
async function api(body){const {data,error}=await supabase.functions.invoke('flipper-spiel',{body});if(error||!data?.ok)throw Error(data?.fehler||'Spielserver nicht erreichbar.');return data.partie;}
async function begin(){
 if(!session||busy||pending)return;unlock();busy=true;buttons();msg('Automat wird gestartet …');const epoch=authEpoch;
 try {const p=await api({aktion:'starten'});if(epoch!==authEpoch)return;partie=p;document.activeElement?.blur();s=create(p.seed);inputs=[];lastMask=0;release();acc=0;active=true;paused=false;$('overlay').hidden=true;msg('Abschuss halten und loslassen.');}
 catch(e){if(epoch===authEpoch){overlay('Start nicht möglich',e.message,'Erneut versuchen');msg(e.message);}}
 finally{busy=false;buttons();}
}
async function finish(){
 if(!partie||busy)return;active=false;paused=false;release();pending=true;busy=true;buttons();overlay('Spiel beendet',fmt(s.score)+' Punkte · Ergebnis wird geprüft …','Bitte warten',false);
 const p=partie,epoch=authEpoch;
 try{const saved=await api({aktion:'abschliessen',id:p.id,ticks:s.tick,eingaben:inputs});if(epoch!==authEpoch)return;pending=false;partie=null;overlay('Spiel beendet',fmt(saved.punkte)+' Punkte! Ergebnis gespeichert.','Neue Partie');msg('Highscore aktualisiert.');await loadRank(false);}
 catch(e){if(epoch===authEpoch){overlay('Spiel beendet',fmt(s.score)+' Punkte. Speichern fehlgeschlagen. Nutze „Ergebnis erneut speichern“.','Warten',false);msg(e.message);}}
 finally{busy=false;buttons();}
}
$('start').onclick=()=>{if(active&&paused)togglePause();else begin();};
$('retry').onclick=finish;
$('abort').onclick=async()=>{if(!active||busy||!partie)return;if(!confirm('Diese Partie ohne Highscore abbrechen?'))return;paused=true;release();busy=true;buttons();try{await api({aktion:'abbrechen',id:partie.id});active=false;paused=false;partie=null;s=create(1);overlay('Partie abgebrochen','Der Automat ist wieder frei.','Neue Partie');msg('Partie abgebrochen.');await loadRank(false);}catch(e){overlay('Pause',e.message,'Weiterspielen');msg(e.message);}finally{busy=false;buttons();}};
function frame(now){const delta=lastTime?Math.min(.10,(now-lastTime)/1000):0;lastTime=now;if(active&&!paused&&!busy){acc+=delta;while(acc>=DT&&active){const m=mask();if(m!==lastMask){if((m&3)&~lastMask)fx('flip');inputs.push([s.tick+1,m]);lastMask=m;}step(s,m);for(const ev of s.events){fx(ev.type);if(['bumper','jackpot','multi','extra'].includes(ev.type)){flashType=ev.type;flashUntil=now+(['jackpot','multi','extra'].includes(ev.type)?1100:120);}const labels={launch:'Kugel im Spiel!',jackpot:'JACKPOT! +'+fmt(ev.points),multi:'MULTIBALL!',extra:'EXTRA-KUGEL!',drain:'Kugel verloren.',target:'Modul getroffen +'+fmt(ev.points),bumper:'+'+fmt(ev.points)};if(labels[ev.type])msg(labels[ev.type],1700);}acc-=DT;if(s.ended){void finish();break;}}if(msgUntil&&now>msgUntil){msg(s.ready?'Abschuss halten und loslassen.':'Maschinenmodule treffen!');}}else acc=0;draw();requestAnimationFrame(frame);}
async function loadRank(count=true){if(!session)return;const epoch=authEpoch;$('rankstatus').textContent='Wird geladen …';try{const {data,error}=await supabase.rpc('flipper_bestenliste',{p_aufruf:count});if(error||!data)throw Error('Highscore nicht erreichbar.');if(epoch!==authEpoch)return;$('personal').textContent=fmt(data.eigen.bestleistung);$('completed').textContent=data.eigen.beendet;$('rank').replaceChildren();for(const r of data.liste){const li=document.createElement('li');li.value=Number(r.rang);const score=document.createElement('strong');score.textContent=fmt(r.punkte);li.append(document.createTextNode(r.alias+(r.ich?' (Du)':'')+' '),score);$('rank').append(li);}$('empty').hidden=data.liste.length>0;$('alias').value=data.alias||'';$('withdraw').disabled=!data.alias;$('rankstatus').textContent=data.alias?'Deine Freigabe ist aktiv.':'Dein Rekord ist privat.';rankLoaded=true;}
catch(e){$('rankstatus').textContent=e.message;}}
$('refresh').onclick=()=>loadRank(true);
$('consent').onsubmit=async e=>{e.preventDefault();if(!session)return;const a=$('alias').value.trim();if(a.length<2||a.length>28){$('rankstatus').textContent='Bitte 2–28 Zeichen eingeben.';return;}const {error}=await supabase.rpc('spielstatistik_freigabe',{p_spielart:'flipper',p_aktiv:true,p_alias:a});if(error){$('rankstatus').textContent='Name nicht verfügbar oder ungültig.';return;}await loadRank(false);};
$('withdraw').onclick=async()=>{const {error}=await supabase.rpc('spielstatistik_freigabe',{p_spielart:'flipper',p_aktiv:false,p_alias:null});if(error){$('rankstatus').textContent='Widerruf fehlgeschlagen.';return;}await loadRank(false);};
async function init(current){authEpoch++;session=current;active=false;paused=false;pending=false;partie=null;release();s=create(1);$('rank').replaceChildren();$('personal').textContent='–';$('completed').textContent='0';$('alias').value='';$('withdraw').disabled=true;if(!current){overlay('Nur für Mitglieder','Melde dich bei Gerstengruss an.','Zur Anmeldung',false);$('overlay-text').append(document.createTextNode(' '));const a=document.createElement('a');a.href='anmeldung-test.html';a.textContent='Anmelden';$('overlay-text').append(a);msg('Bitte anmelden.');$('alias').disabled=$('publish').disabled=$('refresh').disabled=$('withdraw').disabled=true;$('rank').replaceChildren();$('personal').textContent='–';$('completed').textContent='0';}else{overlay('Bereit, Gerstenheld?','Triff die vier Maschinenmodule. Hole den Jackpot und starte den Multiball!','Spiel starten');msg('Spielbereit.');$('alias').disabled=$('publish').disabled=$('refresh').disabled=false;await loadRank(true);}buttons();}
requestAnimationFrame(frame);const {data}=await supabase.auth.getSession();await init(data?.session||null);supabase.auth.onAuthStateChange((event,ss)=>{if(ss?.user?.id!==session?.user?.id)setTimeout(()=>init(ss||null),0);else session=ss||null;});
