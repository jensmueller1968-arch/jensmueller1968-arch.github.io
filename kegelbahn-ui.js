import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const URL='https://ipvgikposcbwpbwehpbw.supabase.co';
const KEY='sb_publishable_9_cje1CsYa1WjgByeiLolQ_tablDBPZ';
const supabase=createClient(URL,KEY);
const $=id=>document.getElementById(id);
let member=null,authGeneration=0,lobby={mein_tisch:null,tische:[]},snapshot=null,gameMode=false;
let queue=Promise.resolve(),polling=false,manualPending=false,timer=null,failures=0;
let messageText="Die Kegelbahn wird geladen …",messageWarn=false,messageUntil=Infinity;
let shownVersion=null,clockSync=null,wasInGame=false,renderedGameKey=null,grussEnd=0;
const GRUESSE={hallo:'👋 Hallo zusammen!',viel_glueck:'🎳 Viel Glück!',prost:'🍻 Prost!',stark:'💪 Starker Wurf!',gut_gespielt:'👏 Gut gespielt!',tschuess:'👋 Tschüss!'};
const fmt=n=>Number(n).toLocaleString('de-DE');
function el(tag,cls='',str=''){const node=document.createElement(tag);if(cls)node.className=cls;if(str!==''&&str!==null)node.textContent=String(str);return node}
function button(label,cls,fn,disabled=false){const b=el('button',cls,label);b.type='button';b.disabled=!!disabled;b.onclick=fn;return b}
function showMessage(text='',warn=false,duration=7000){messageText=text;messageWarn=warn;messageUntil=duration===Infinity?Infinity:Date.now()+duration;paintNotice()}
function paintNotice(){const show=!!messageText&&Date.now()<messageUntil;$('notice').hidden=!show;$('notice').className='notice'+(messageWarn?' warn':'');$('notice').textContent=show?messageText:''}
function checkEpoch(epoch){if(epoch!==authGeneration||!member)throw Error('SESSION_CHANGED')}
function currentTable(){return lobby.tische.find(t=>t.id===lobby.mein_tisch)||null}
async function lobbyCall(aktion='liste',tisch=null,groesse=null,modus=null){
  const epoch=authGeneration,params={p_aktion:aktion};if(tisch!==null)params.p_tisch=tisch;if(groesse!==null)params.p_groesse=groesse;if(modus!==null)params.p_modus=modus;
  const {data,error}=await supabase.rpc('kegelbahn_lobby',params);checkEpoch(epoch);
  if(error)throw Error(error.message||'Die Tischverwaltung ist nicht erreichbar.');
  if(!data||!Array.isArray(data.tische))throw Error('Ungültige Antwort der Tischverwaltung.');
  lobby=data;return data;
}
async function edgeCall(body){
  const epoch=authGeneration;
  const {data,error}=await supabase.functions.invoke('kegelbahn-spiel',{body});checkEpoch(epoch);
  if(error){
    let payload=null,status=null;
    try{const response=error.context;status=response?.status??null;if(typeof response?.json==='function')payload=await response.json()}catch{}
    const msg=payload?.fehler||(status===401?'Anmeldung abgelaufen. Bitte erneut anmelden.':'Spielserver nicht erreichbar.');
    const err=Error(msg+(status?' ('+status+')':''));err.status=status;err.code=payload?.code;throw err;
  }
  if(!data||typeof data!=='object')throw Error('Ungültige Antwort des Spielservers.');
  if(data.tisch){
    snapshot=data.tisch;grussEnd=performance.now();const g=snapshot.partie,id=g?.id??null;
    const c=g?.turnClock;
    clockSync=c&&Number.isFinite(c.remainingMs)?{id,key:c.key,end:performance.now()+Math.max(0,c.remainingMs)}:null;
    const version=g?id+':'+g.version:null;
    if(version!==shownVersion){shownVersion=version;}
  }
  if(!data.ok)showMessage(data.fehler||'Bitte versuche es erneut.',true);
  return data;
}
function report(err){if(err?.message==='SESSION_CHANGED')return;failures=Math.min(5,failures+1);showMessage(err?.message||'Verbindung unterbrochen. Neuer Versuch folgt.',true,11000)}
function schedule(){
  clearTimeout(timer);if(!member||document.hidden||manualPending||polling)return;
  const g=gameMode?snapshot?.partie:null,actor=g?.turn?g.spieler?.[g.turn.p]:null;
  let delay=failures?Math.min(12000,3500+failures*1500):
    gameMode&&g&&!g.beendet?(g.status==='wurfende'?1000:actor?.ki||actor?.kiVertretung?950:actor?.binIch?2200:1550):
    gameMode?4000:lobby.mein_tisch!==null?2600:5000;
  timer=setTimeout(pollOnce,delay);
}
async function poll(){
  if(!member)return;
  if(gameMode&&snapshot?.tisch_id){
    try{await edgeCall({aktion:'laden',tisch_id:snapshot.tisch_id})}
    catch(e){if(e.status===403){snapshot=null;gameMode=false;await lobbyCall();showMessage('Du sitzt nicht mehr an diesem Tisch.',true)}else throw e}
  }else{
    await lobbyCall();const mine=currentTable();
    if(mine?.status==='spielt'){await edgeCall({aktion:'laden',tisch_id:mine.id});gameMode=!!snapshot?.partie}
  }
  failures=0;
}
function pollOnce(){
  if(polling||manualPending||!member||document.hidden)return;
  polling=true;clearTimeout(timer);
  queue=queue.then(poll).catch(report).finally(()=>{polling=false;render();schedule()});
}
function manual(work){
  if(!member||manualPending)return;
  clearTimeout(timer);manualPending=true;showMessage('');render();
  queue=queue.then(async()=>{await work();failures=0}).catch(report).finally(()=>{manualPending=false;render();schedule()});
}
function lobbyAction(aktion,tisch=null,groesse=null,modus=null){manual(()=>lobbyCall(aktion,tisch,groesse,modus))}
function startTisch(id){
  manual(async()=>{let r=await edgeCall({aktion:'starten',tisch_id:id});if(r.ok&&snapshot?.partie){gameMode=true;$('detail').open=false}else await lobbyCall()})
}
function backToLobby(){
  manual(async()=>{gameMode=false;snapshot=null;shownVersion=null;clockSync=null;await lobbyCall();if(currentTable()?.status==='spielt'){await edgeCall({aktion:'laden',tisch_id:currentTable().id});gameMode=!!snapshot?.partie}})
}

function modusName(modus){return modus==='abraeumen'?'Abräumen':'In die Vollen'}
function doThrow(){
  const s=snapshot,g=s?.partie;
  if(!g||g.beendet||g.abgebrochen||!g.can?.werfen||manualPending||animationAktiv())return;
  const richtung=Number($('aimInput').value),staerke=powerAt(performance.now());
  if(!Number.isInteger(richtung)||richtung < -100||richtung>100||!Number.isInteger(staerke)||staerke<0||staerke>100)return;
  if(window.gerstengrussTon?.enabled())void window.gerstengrussTon.unlock();
  manual(()=>edgeCall({aktion:'zug',tisch_id:s.tisch_id,partie_id:g.id,version:g.version,zug:'werfen',richtung,staerke}));
}
function reclaimPlace(){
  const s=snapshot,g=s?.partie;
  if(!g||g.beendet||g.abgebrochen||!g.can?.zurueck)return;
  manual(async()=>{const r=await edgeCall({aktion:'zurueck',tisch_id:s.tisch_id,partie_id:g.id});if(r.ok)showMessage('Du spielst wieder selbst!');});
}
function lobbyRender(){
  for(const id of ['createTable','sizeChoice','modeChoice'])$(id).disabled=manualPending||lobby.mein_tisch!==null;
  const tables=$('tables');tables.replaceChildren();
  if(!lobby.tische.length){tables.append(el('div','panel','Noch kein Kegeltisch geöffnet. Eröffne einen Tisch mit zwei bis sechs Spielern!'));return}
  for(const t of lobby.tische){
    const mine=t.id===lobby.mein_tisch,own=t.sitze.find(s=>s.bin_ich),full=t.sitze.length>=t.groesse;
    const panel=el('section','lobby-tisch'+(mine?' mine':''));
    const title=el('div','tisch-title');title.append(el('h3','','Kegeltisch '+t.id+' · '+t.groesse+'er'),el('span','',t.sitze.length+'/'+t.groesse));panel.append(title,el('p','table-mode',modusName(t.modus)+' · 10 Würfe je Spieler'));
    const seats=el('div','lobby-seats');
    for(let i=0;i<t.groesse;i++){
      const s=t.sitze.find(z=>z.platz===i);const seat=el('div','lobby-seat'+(!s?' empty-seat':''));
      if(s){seat.append(el('strong','',(s.bin_ich?'👤 ':'')+s.name),el('small','',[s.bin_ich?'Du':null,s.gastgeber?'Gastgeber':null,s.bereit?'✓ Bereit':'Noch nicht bereit'].filter(Boolean).join(' · ')))}
      else{seat.append(el('strong','','Freier Platz'),el('small','','Wird beim Start mit KI besetzt'))}
      seats.append(seat)
    }
    panel.append(seats);const actions=el('div','tisch-buttons');
    if(mine&&t.status==='wartet'){
      if(t.blockiert)panel.append(el('p','lobby-intro','Dieser Tisch kann wegen einer Blockierung nicht starten.'));
      actions.append(button(own?.bereit?'Nicht mehr bereit':'✓ Ich bin bereit',own?.bereit?'secondary':'primary',()=>lobbyAction(own?.bereit?'nicht_bereit':'bereit',t.id),manualPending));
      if(t.bin_gastgeber){
        const allReady=t.sitze.length>0&&t.sitze.every(s=>s.bereit);
        if(own?.bereit&&t.sitze.some(s=>!s.bin_ich&&!s.bereit))actions.append(button('Unbereite Plätze freigeben','',()=>{if(confirm('Unbereite Mitspieler vom Tisch entfernen? Freie Plätze werden beim Start mit KI besetzt.'))lobbyAction('freigeben',t.id)},manualPending));
        actions.append(button('🎳 Partie starten','primary',()=>startTisch(t.id),manualPending||!allReady||t.blockiert));
      }else panel.append(el('p','lobby-intro','Der Gastgeber startet, sobald alle bereit sind.'));
      actions.append(button('Tisch verlassen','quiet',()=>lobbyAction('verlassen',t.id),manualPending));
    }else if(mine&&t.status==='spielt'){
      actions.append(button('Zur laufenden Partie','primary',()=>manual(async()=>{await edgeCall({aktion:'laden',tisch_id:t.id});gameMode=!!snapshot?.partie}),manualPending));
    }else{
      actions.append(button(full?'Tisch voll':'Platz nehmen','primary',()=>lobbyAction('beitreten',t.id),manualPending||full||lobby.mein_tisch!==null||t.status!=='wartet'));
    }
    panel.append(actions);tables.append(panel);
  }
}
function paintGruesse(){
  const target=$('grussText'),g=snapshot?.partie;
  const messages=(snapshot?.gruesse??[]).filter(x=>x.rest>performance.now()-grussEnd&&GRUESSE[x.code]&&g?.spieler?.[x.platz]);
  target.textContent=messages.map(x=>g.spieler[x.platz].name+': '+GRUESSE[x.code]).join(' · ');
  target.hidden=!messages.length;
}

// Die Bahn selbst: ein dynamisches, perspektivisches Bild. Keine fremden Spielgrafiken.
const layout=[{x:0,y:0},{x:-.5,y:1},{x:.5,y:1},{x:-1,y:2},{x:0,y:2},{x:1,y:2},{x:-.5,y:3},{x:.5,y:3},{x:0,y:4}];
const canvas=$('lane'),ctx=canvas.getContext('2d');
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let animation=null,animationKey=null,animationGame=null,dirtyLane=true,turnKey=null,powerEpoch=performance.now(),lastPower=-1;
const ANIM_MS=1550;
function animationAktiv(){return !!animation&&performance.now()-animation.start<ANIM_MS}
function powerAt(now){
  if($('manualPower').checked)return Math.round(Number($('powerInput').value));
  const f=((now-powerEpoch)%2600+2600)%2600/2600;
  return Math.round(12+88*(f<.5?f*2:2-f*2));
}
function aimLabel(v){return v===0?'Mitte':Math.abs(v)+(v<0?' % links':' % rechts')}
function syncAnimation(g){
  if(!g||g.abgebrochen){animation=null;animationKey=null;animationGame=null;dirtyLane=true;return}
  const changed=animationGame!==g.id;
  if(changed){animationGame=g.id;animationKey=null;animation=null}
  const w=g.letzterWurf,key=w?g.id+':'+w.serie:null;
  if(w&&key!==animationKey){
    animationKey=key;
    // Bei Wiedereinstieg in eine neue Entscheidung keinen alten Wurf abspielen.
    if(!changed||g.status==='wurfende'){
      animation=reduced?null:{wurf:w,start:performance.now()};
      if(!document.hidden)playThrowSound(w.wert);
    }
  }
  const nextTurn=g.turn?g.id+':'+g.turn.serie:null;
  if(nextTurn!==turnKey){
    turnKey=nextTurn;powerEpoch=performance.now();lastPower=-1;
  }
  dirtyLane=true;
}
function polygon(points,fill,stroke=null,width=1){
  ctx.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
}
function ellipse(x,y,rx,ry,fill){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
}
function drawPin(x,y,h,angle=0,alpha=1){
  ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);ctx.rotate(angle);ctx.scale(h/37,h/37);
  ellipse(0,0,8,2.4,'#29170c88');
  const g=ctx.createLinearGradient(-7,0,7,0);g.addColorStop(0,'#a99d79');g.addColorStop(.31,'#fff6db');g.addColorStop(.64,'#f1e7c7');g.addColorStop(1,'#887958');
  ctx.beginPath();ctx.moveTo(-5.4,0);ctx.bezierCurveTo(-8,-4,-9,-10,-6,-17);
  ctx.bezierCurveTo(-4,-23,-2.5,-25,-3.3,-29);ctx.bezierCurveTo(-7.3,-39,7.3,-39,3.3,-29);
  ctx.bezierCurveTo(2.5,-25,4,-23,6,-17);ctx.bezierCurveTo(9,-10,8,-4,5.4,0);ctx.closePath();
  ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#6b583e';ctx.lineWidth=.55;ctx.stroke();
  ctx.fillStyle='#aa3928';ctx.fillRect(-3.1,-28,6.2,2.5);
  ctx.fillStyle='#d75640';ctx.fillRect(-3.4,-24.5,6.8,1.9);ctx.restore();
}
function drawBall(x,y,r){
  ellipse(x,y+r*.73,r*1.18,r*.34,'#130d09a0');
  const bg=ctx.createRadialGradient(x-r*.36,y-r*.38,r*.08,x,y,r);bg.addColorStop(0,'#9bceaf');bg.addColorStop(.30,'#427e65');bg.addColorStop(.76,'#174332');bg.addColorStop(1,'#0c2118');
  ellipse(x,y,r,r,bg);ctx.beginPath();ctx.arc(x-r*.20,y-r*.21,r*.56,3.75,5.12);ctx.lineWidth=Math.max(.6,r*.085);ctx.strokeStyle='#d2e7c07c';ctx.stroke();
}
function drawLane(g,now){
  if(!ctx||!g||g.abgebrochen)return;
  const box=canvas.getBoundingClientRect(),W=box.width,H=box.height;if(W<1||H<1)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  // Holzvertäfelung, warme Leuchten, dunkler Fangbereich.
  const wall=ctx.createLinearGradient(0,0,0,H);wall.addColorStop(0,'#29170e');wall.addColorStop(.48,'#54301b');wall.addColorStop(1,'#1c100a');ctx.fillStyle=wall;ctx.fillRect(0,0,W,H);
  for(let i=0;i<10;i++){ctx.fillStyle=i%2?'#8a542230':'#2c170c44';ctx.fillRect(i*W/10,0,W/10-1,H*.57)}
  for(const lx of [.12,.88]){
    const x=lx*W,y=H*.12,R=Math.min(W*.25,H*.35);const light=ctx.createRadialGradient(x,y,0,x,y,R);light.addColorStop(0,'#ffde8a88');light.addColorStop(.30,'#b67b3644');light.addColorStop(1,'#ac6b2600');ellipse(x,y,R,R,light);
    ctx.fillStyle='#b88b4a';ctx.fillRect(x-1,0,2,y*.64);ellipse(x,y*.76,Math.max(7,W*.023),H*.026,'#e2b868');ellipse(x,y*.90,Math.max(5,W*.017),H*.013,'#fff0b0');
  }
  polygon([[W*.245,H*.10],[W*.755,H*.10],[W*.785,H*.49],[W*.215,H*.49]],'#1d120ae8','#9d713e',2);
  // Kegelbahn: perspektivische Rinnen und helle Parkettstäbe.
  const near=H*.986,far=H*.215;
  polygon([[W*.23,far],[W*.77,far],[W*.995,near],[W*.005,near]],'#7b4c29','#2d180c',2);
  polygon([[W*.27,far],[W*.73,far],[W*.94,near],[W*.06,near]],'#7e4f2b','#d9aa67',1.7);
  const wood=ctx.createLinearGradient(0,far,0,near);wood.addColorStop(0,'#9a683c');wood.addColorStop(.47,'#d9b477');wood.addColorStop(1,'#b78447');
  polygon([[W*.285,far],[W*.715,far],[W*.915,near],[W*.085,near]],wood,'#eac48b',.8);
  const fx1=W*.285,fx2=W*.715,nx1=W*.085,nx2=W*.915;
  const sheen=ctx.createLinearGradient(0,far,W,near);sheen.addColorStop(0,'#fff6ca00');sheen.addColorStop(.48,'#fff3c327');sheen.addColorStop(1,'#fff0c000');
  polygon([[fx1,far],[fx2,far],[nx2,near],[nx1,near]],sheen);
  for(let i=1;i<13;i++){
    const t=i/13;ctx.beginPath();ctx.moveTo(fx1+(fx2-fx1)*t,far);ctx.lineTo(nx1+(nx2-nx1)*t,near);
    ctx.strokeStyle=i%2?'#6c431c49':'#f3d9a03b';ctx.lineWidth=.75;ctx.stroke();
  }
  for(const t of [.22,.40,.65,.84]){
    const y=far+(near-far)*t,left=fx1+(nx1-fx1)*t,right=fx2+(nx2-fx2)*t;
    ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.strokeStyle='#6a46252f';ctx.lineWidth=.7;ctx.stroke();
  }
  // Kleine Zielmarkierungen auf der Bahn.
  for(let i=-2;i<=2;i++){const x=W*.5+i*W*.061,y=H*.74-Math.abs(i)*H*.018;polygon([[x,y-3],[x-3,y+3],[x+3,y+3]],'#8153298c')}
  const w=animation?.wurf,elapsed=animation?(now-animation.start):Infinity;
  const animating=!!w&&elapsed<ANIM_MS;
  const rollEnd=ANIM_MS*.64;
  let rack=g.turn?.stand??g.letzterWurf?.rest??[0,1,2,3,4,5,6,7,8];
  if(animating)rack=w.vorher;
  const sorted=[...rack].sort((a,b)=>layout[b].y-layout[a].y);
  const spread=W*.153;
  for(const id of sorted){
    const p=layout[id],depth=p.y/4;
    const px=W*.5+p.x*spread*(1-depth*.08),py=H*(.46-depth*.206);
    const pinH=H*(.168-depth*.043);
    let angle=0,alpha=1;
    if(animating&&elapsed>=rollEnd&&w.gefallen.includes(id)){
      const f=Math.min(1,Math.max(0,(elapsed-rollEnd-(id%3)*24)/(ANIM_MS-rollEnd-48)));
      angle=(p.x<0||p.x===0&&id%2===0?-1:1)*1.45*f;
      alpha=1-.65*f;
    }
    drawPin(px,py,pinH,angle,alpha);
  }
  // Richtungslinie ist nur eine Hilfe für den eigenen, noch nicht ausgeführten Wurf.
  if(!animating&&g.can?.werfen&&!g.beendet){
    const aim=Number($('aimInput').value)/100;
    const target=W*.5+aim*spread*1.65;
    ctx.beginPath();ctx.setLineDash([6,5]);ctx.moveTo(W*.5,H*.88);ctx.lineTo(target,H*.49);
    ctx.strokeStyle='#fff7c0d0';ctx.lineWidth=1.6;ctx.stroke();ctx.setLineDash([]);
    ellipse(target,H*.49,5,3,'#fff3a7');drawBall(W*.5,H*.90,Math.max(12,H*.067));
  }else if(animating&&elapsed<rollEnd){
    const t=Math.max(0,Math.min(1,elapsed/Math.max(1,rollEnd)));
    const target=W*.5+w.ziel/100*spread*1.65;
    const px=W*.5+(target-W*.5)*t,py=H*(.90-.45*t);
    drawBall(px,py,Math.max(5,H*(.067-.040*t)));
  }
}

function playThrowSound(n){ void window.gerstengrussTon?.play('kegel',n); }

function paintPower(now){
  if($('throwPanel').hidden)return;
  const n=powerAt(now);
  if(n!==lastPower){lastPower=n;$('powerLabel').textContent=n+' %';$('powerMarker').style.left=n+'%'}
  $('throwButton').disabled=manualPending||animationAktiv()||!snapshot?.partie?.can?.werfen;
}
function frame(now){
  if(!document.hidden&&gameMode&&snapshot?.partie&&!snapshot.partie.abgebrochen){
    const g=snapshot.partie;
    if(animation&&now-animation.start>=ANIM_MS){animation=null;dirtyLane=true}
    if(dirtyLane||animation){drawLane(g,now);dirtyLane=false}
    paintPower(now);
  }
  requestAnimationFrame(frame);
}
function gameRender(){
  const g=snapshot?.partie;
  $('leaveButton').hidden=!g||g.beendet||g.abgebrochen;
  $('leaveButton').disabled=manualPending;
  $('grussBox').hidden=!snapshot?.kann_gruss||!g||g.abgebrochen;
  $('returnButton').hidden=true;$('throwPanel').hidden=true;$('result').hidden=true;
  syncAnimation(g);
  if(!g||g.abgebrochen){
    $('round').textContent='';$('phase').textContent='Partie beendet';$('tableSize').textContent='';
    $('status').className='status done';$('statusText').textContent='Übungspartie abgebrochen.';$('turnSeconds').hidden=true;
    $('seats').replaceChildren();$('history').replaceChildren();
    $('laneCaption').textContent='Partie abgebrochen';$('laneResult').textContent='–';$('help').textContent='';
    if(ctx)ctx.clearRect(0,0,canvas.width,canvas.height);
    $('result').hidden=false;$('resultTitle').textContent='Partie beendet';$('resultText').textContent='Es wurde kein Bier abgebucht.';$('backButton').disabled=manualPending;return;
  }
  const t=g.turn,w=g.letzterWurf;
  $('round').textContent=g.beendet?'Ergebnis':g.phase==='stechen'?'Stechen '+g.stechen:'Runde '+g.runde+' / '+g.wurfLimit;
  $('phase').textContent=modusName(g.modus);$('tableSize').textContent=snapshot.groesse+'er · Tisch '+snapshot.tisch_id;
  const seats=$('seats');seats.replaceChildren();
  for(let i=0;i<g.spieler.length;i++){
    const p=g.spieler[(g.start+i)%g.spieler.length],active=t&&t.p===p.platz;
    const card=el('div','seat'+(active?' active':'')+(g.beendet&&p.platz===g.sieger?' winner':''));
    const left=el('div'),name=spielbildName(el('div','name'),p,p.name,p.ki||p.kiVertretung?'🤖 ':''),tags=el('div','badges');
    if(p.binIch)tags.append(el('span','tag','Du'));
    if(p.ki||p.kiVertretung)tags.append(el('span','tag ki',p.kiVertretung?'Vertretung':'KI'));
    if(active)tags.append(el('span','tag','Am Zug'));
    if(g.beendet&&p.platz===g.sieger)tags.append(el('span','tag','🏆 Sieger'));
    left.append(name,tags);
    const score=el('div','score',String(p.punkte));score.append(el('small','','Holz'));
    const row=el('div','wurfzeile');row.setAttribute('aria-label','Ergebnisse: '+p.wuerfe.join(', '));
    for(let n=0;n<g.wurfLimit;n++){
      const v=p.wuerfe[n],c=el('span','wurfpunkt'+(v!==undefined?' done':'')+(v===9?' neun':''),v===undefined?'·':String(v));row.append(c);
    }
    const note=el('div','seat-note',p.zuege+'/'+g.wurfLimit+' Würfe'+(g.stechen&&p.stechwert!==null?' · Stechen: '+p.stechwert:p.letzterWert!==null?' · Zuletzt: '+p.letzterWert:''));
    card.append(left,score,row,note);seats.append(card);
  }
  if(g.beendet){
    $('status').className='status done';$('statusText').textContent='🏆 '+g.spieler[g.sieger]?.name+' gewinnt!';
    $('result').hidden=false;$('resultTitle').textContent=g.spieler[g.sieger]?.name+' gewinnt!';
    $('resultText').textContent=g.spieler[g.sieger]?.punkte+' Holz'+(g.stechen?' · Entscheidung im Stechen':'')+' · Kein Bier wurde abgebucht.';
    $('backButton').disabled=manualPending;
  }else if(g.can?.zurueck){
    $('status').className='status other';$('statusText').textContent='Die KI vertritt dich vorübergehend.';
    $('returnButton').hidden=false;$('returnButton').disabled=manualPending;
  }else if(g.status==='wurfende'){
    $('status').className='status done';$('statusText').textContent=w?g.spieler[w.p].name+' · '+(w.wert===9?'Alle Neune!':w.wert+' Holz'):'Der nächste Wurf wird vorbereitet …';
  }else if(g.can?.werfen){
    $('status').className='status you';$('statusText').textContent='🔔 DU BIST DRAN! · '+(g.phase==='stechen'?'Stechen':'Wurf '+t.nummer+'/'+g.wurfLimit);
    $('throwPanel').hidden=false;
  }else{
    const p=t&&g.spieler[t.p];$('status').className='status other';$('statusText').textContent=p?p.name+(p.ki||p.kiVertretung?' (KI)':'')+' ist am Zug …':'Warten auf den nächsten Wurf …';
  }
  const stand=t?.stand??w?.rest??[];
  $('laneCaption').textContent=t?g.spieler[t.p].name+' · '+stand.length+' Kegel stehen':g.beendet?'Partie beendet':'Ergebnis des Wurfs';
  $('laneResult').textContent=w?(w.wert===9?'Alle Neune!':w.wert+' Holz'):'–';
  canvas.setAttribute('aria-label','Kegelbahn. '+$('laneCaption').textContent+'. Letzter Wurf: '+$('laneResult').textContent);
  $('help').textContent=g.beendet?'':g.can?.zurueck?'Du kannst deinen Platz jederzeit zurückholen.':g.phase==='stechen'?'Stechen: Nur die punktgleichen Führenden werfen.':g.modus==='abraeumen'?'Jeder behält sein eigenes Kegelbild. Alle abgeräumt? Dann werden neun neue Kegel gestellt.':'Vor jedem Wurf stehen alle neun Kegel.';
  $('history').replaceChildren(...(g.log??[]).map(m=>el('li','',m)));
  $('aimInput').disabled=manualPending;$('manualPower').disabled=manualPending;$('powerInput').disabled=manualPending;
  $('powerInput').hidden=!$('manualPower').checked;
  for(const b of $('grussButtons').querySelectorAll('button'))b.disabled=manualPending;
  paintPower(performance.now());paintClock();paintGruesse();
}
function paintClock(){
  const g=snapshot?.partie,clock=g?.turnClock,c=clockSync;
  const show=!!(gameMode&&g&&!g.beendet&&clock&&c&&c.id===g.id&&c.key===clock.key);
  const badge=$('turnSeconds');badge.hidden=!show;
  if(show){
    const secs=Math.max(0,Math.ceil((c.end-performance.now())/1000));badge.textContent=secs+' s';
    $('status').classList.toggle('urgent',!!g.can?.werfen&&secs<=10);
  }else $('status').classList.remove('urgent');
}

// Profilbilder sind ausschließlich eine optionale Anzeige: kein Warten auf
// Bilder beim Spielzug, keine Änderung an den Spielserver-Aufrufen.
const SPIELBILDER_SPIEL='kegeln';
let spielbildState={key:'',serial:0,next:0,pending:false,bilder:new Map()};
function spielbildContext(inGame=!!member&&gameMode){
  const g=snapshot?.partie;
  const reale=(g?.seats??g?.spieler??[]).filter(p=>!p.ki&&!p.kiVertretung);
  if(!inGame||!member||!g||g.abgebrochen||reale.length<2||!snapshot?.tisch_id||!g.id)
    return {key:'',reale:[]};
  const plaetze=reale.map(p=>p.platz).sort((a,b)=>a-b);
  return {key:[authGeneration,member.id,snapshot.tisch_id,g.id,...plaetze].join(':'),reale:plaetze,tisch:snapshot.tisch_id,partie:g.id};
}
function spielbildPaintSlot(slot){
  const b=slot.dataset.ggContext===String(spielbildState.serial)
    ?spielbildState.bilder.get(Number(slot.dataset.ggPlatz)):null;
  const url=b&&b.exp>Date.now()?b.url:null;
  const fallback=slot.querySelector('.gg-bild-fallback'),old=slot.querySelector('img');
  if(old&&old.getAttribute('src')===url)return;
  old?.remove();
  if(fallback)fallback.hidden=false;
  if(!url)return;
  const img=document.createElement('img');img.className='gg-spiel-avatar';img.alt='';
  img.hidden=true;img.decoding='async';img.referrerPolicy='no-referrer';
  img.addEventListener('load',()=>{
    if(!slot.contains(img))return;
    if(fallback)fallback.hidden=true;
    img.hidden=false;
  },{once:true});
  img.addEventListener('error',()=>{
    if(!slot.contains(img))return;
    img.remove();if(fallback)fallback.hidden=false;
    const p=Number(slot.dataset.ggPlatz);
    if(slot.dataset.ggContext===String(spielbildState.serial)&&spielbildState.bilder.get(p)?.url===url){
      spielbildState.bilder.delete(p);
    }
  },{once:true});
  slot.append(img);img.src=url;
}
function spielbildPaint(){
  document.querySelectorAll('.gg-spielbild-slot').forEach(spielbildPaintSlot);
}
function spielbildName(node,p,label,prefix=''){
  if(!spielbildState.key||p.ki||p.kiVertretung){
    node.textContent=prefix+label;return node;
  }
  const wrap=document.createElement('span');wrap.className='gg-spielbild-name';
  const slot=document.createElement('span');slot.className='gg-spielbild-slot';
  slot.dataset.ggPlatz=String(p.platz);slot.dataset.ggContext=String(spielbildState.serial);
  slot.setAttribute('aria-hidden','true');
  const fallback=document.createElement('span');fallback.className='gg-bild-fallback';fallback.textContent=prefix;
  slot.append(fallback);wrap.append(slot,document.createTextNode(label));node.replaceChildren(wrap);
  spielbildPaintSlot(slot);return node;
}
function spielbildSync(inGame){
  const ctx=spielbildContext(inGame);
  if(ctx.key!==spielbildState.key){
    spielbildState={key:ctx.key,serial:spielbildState.serial+1,next:0,pending:false,bilder:new Map()};
    spielbildPaint();
  }
  const st=spielbildState;
  if(!ctx.key||document.hidden||st.pending||Date.now()<st.next)return;
  st.pending=true;st.next=Date.now()+60000;
  const valid=()=>st===spielbildState&&ctx.key===spielbildContext().key;
  void (async()=>{
    try{
      const {data,error}=await supabase.rpc('spiel_profilbilder',{p_spiel:SPIELBILDER_SPIEL,p_tisch:ctx.tisch,p_partie:ctx.partie});
      if(!valid())return;
      if(error||!Array.isArray(data))throw Error('Profilbilder nicht verfügbar');
      const now=Date.now(),des=new Map();
      for(const row of data){
        if(!ctx.reale.includes(row?.platz)||typeof row.profilbild!=='string'||!row.profilbild)continue;
        des.set(row.platz,row.profilbild);
      }
      // Entfernte/neu moderierte Bilder sofort ausblenden; vorhandene URLs
      // wiederverwenden, solange sie sicher vor dem Ablauf liegen.
      const behalten=new Map();
      for(const [p,path] of des){
        const alt=st.bilder.get(p);
        if(alt?.path===path&&alt.exp>now)behalten.set(p,alt);
      }
      st.bilder=behalten;spielbildPaint();
      const fehlend=[...des].filter(([p,path])=>!behalten.has(p)||behalten.get(p).exp<=now+60000);
      const urls=await Promise.all(fehlend.map(async([p,path])=>{
        try{
          const {data,error}=await supabase.storage.from('profilbilder-freigegeben').createSignedUrl(path,300);
          if(error||!data?.signedUrl)return null;
          return [p,{path,url:data.signedUrl,exp:Date.now()+240000}];
        }catch{return null;}
      }));
      if(!valid())return;
      for(const pair of urls)if(pair)st.bilder.set(...pair);
      spielbildPaint();
    }catch{
      if(valid()){st.bilder.clear();st.next=Date.now()+30000;spielbildPaint();}
    }finally{if(st===spielbildState)st.pending=false;}
  })();
}

function render(){
  const inGame=!!member&&gameMode;spielbildSync(inGame);
  $('loginPanel').hidden=!!member||messageText==='Die Kegelbahn wird geladen …';
  $('lobby').hidden=!member||inGame;$('game').hidden=!inGame;
  if(inGame&&!wasInGame){window.scrollTo(0,0);dirtyLane=true}
  if(!inGame&&wasInGame){animation=null;animationGame=null;animationKey=null;turnKey=null}
  wasInGame=inGame;document.body.setAttribute('aria-busy',String(manualPending));paintNotice();
  if(inGame){const g=snapshot?.partie,key=[snapshot?.tisch_id,g?.id,g?.version,!!g?.abgebrochen,!!g?.beendet,manualPending,!!snapshot?.kann_gruss].join(':');
    if(renderedGameKey!==key){renderedGameKey=key;gameRender()}else{paintClock();paintGruesse()}
  }else{renderedGameKey=null;$('leaveButton').hidden=true;if(member)lobbyRender()}
}
async function init(){
  const epoch=++authGeneration;clearTimeout(timer);
  try{
    const {data,error}=await supabase.auth.getUser();if(epoch!==authGeneration)return;
    member=error?null:data?.user||null;
    if(!member){showMessage('Bitte melde dich mit deinem Gerstengruss-Konto an.',false,Infinity);render();return}
    lobby={mein_tisch:null,tische:[]};snapshot=null;gameMode=false;shownVersion=null;clockSync=null;
    showMessage('');render();pollOnce();
  }catch{if(epoch===authGeneration){member=null;showMessage('Anmeldung konnte nicht geprüft werden.',true,Infinity);render()}}
}
$('createTable').onclick=()=>lobbyAction('erstellen',null,Number($('sizeChoice').value),$('modeChoice').value);
$('leaveButton').onclick=()=>{
  const g=snapshot?.partie;if(!g||g.beendet||g.abgebrochen){backToLobby();return}
  if(!confirm('Diese Übungspartie für alle am Tisch abbrechen? Es wird kein Bier abgebucht.'))return;
  manual(()=>edgeCall({aktion:'abbrechen',tisch_id:snapshot.tisch_id,partie_id:g.id}))
};
$('backButton').onclick=backToLobby;
$('returnButton').onclick=reclaimPlace;
$('throwButton').onclick=doThrow;
$('aimInput').addEventListener('input',()=>{$('aimLabel').textContent=aimLabel(Number($('aimInput').value));dirtyLane=true});
$('manualPower').addEventListener('change',()=>{$('powerInput').hidden=!$('manualPower').checked;powerEpoch=performance.now();lastPower=-1;paintPower(performance.now())});
$('powerInput').addEventListener('input',()=>paintPower(performance.now()));
$('rulesButton').onclick=()=>{if(typeof $('rulesDialog').showModal==='function')$('rulesDialog').showModal();else location.href='spielanleitungen.html#kegeln'};
supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'){++authGeneration;member=null;clearTimeout(timer);snapshot=null;gameMode=false;lobby={mein_tisch:null,tische:[]};showMessage('Bitte erneut anmelden.',false,Infinity);render()}
  else if(event==='SIGNED_IN'&&session?.user&&session.user.id!==member?.id)setTimeout(init,0)
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else{dirtyLane=true;pollOnce()}});
window.addEventListener('resize',()=>{dirtyLane=true});
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{dirtyLane=true}).observe(canvas);
window.addEventListener('online',()=>{showMessage('');pollOnce()});
window.addEventListener('offline',()=>showMessage('Verbindung unterbrochen. Sobald du wieder online bist, kannst du weiterspielen oder deinen Platz zurückholen.',true,Infinity));
for(const [code,label] of Object.entries(GRUESSE))$('grussButtons').append(button(label,'',()=>{if(snapshot?.partie&&snapshot.kann_gruss)manual(()=>edgeCall({aktion:'gruss',tisch_id:snapshot.tisch_id,partie_id:snapshot.partie.id,gruss:code}))}));
setInterval(()=>{if(!document.hidden){paintClock();paintNotice();paintGruesse()}},250);
render();init();requestAnimationFrame(frame);
