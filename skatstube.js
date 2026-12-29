import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const URL='https://ipvgikposcbwpbwehpbw.supabase.co';
const KEY='sb_publishable_9_cje1CsYa1WjgByeiLolQ_tablDBPZ';
const supabase=createClient(URL,KEY);
const $=id=>document.getElementById(id);
let member=null,authGeneration=0,lobby={mein_tisch:null,tische:[]},snapshot=null,gameMode=false;
let queue=Promise.resolve(),polling=false,manualPending=false,timer=null,failures=0;
let messageText="Die Skatstube wird geladen …",messageWarn=false,messageUntil=Infinity;
let shownVersion=null,clockSync=null,wasInGame=false,renderedGameKey=null,grussEnd=0;
const GRUESSE={hallo:'👋 Hallo zusammen!',viel_glueck:'🃏 Gut Blatt!',prost:'🍻 Prost!',stark:'💪 Stark gespielt!',gut_gespielt:'👏 Gut gespielt!',tschuess:'👋 Tschüss!'};
const fmt=n=>Number(n).toLocaleString('de-DE');
function el(tag,cls='',str=''){const node=document.createElement(tag);if(cls)node.className=cls;if(str!==''&&str!==null)node.textContent=String(str);return node}
function button(label,cls,fn,disabled=false){const b=el('button',cls,label);b.type='button';b.disabled=!!disabled;b.onclick=fn;return b}
function showMessage(text='',warn=false,duration=7000){messageText=text;messageWarn=warn;messageUntil=duration===Infinity?Infinity:Date.now()+duration;paintNotice()}
function paintNotice(){const show=!!messageText&&Date.now()<messageUntil;$('notice').hidden=!show;$('notice').className='notice'+(messageWarn?' warn':'');$('notice').textContent=show?messageText:''}
function checkEpoch(epoch){if(epoch!==authGeneration||!member)throw Error('SESSION_CHANGED')}
function currentTable(){return lobby.tische.find(t=>t.id===lobby.mein_tisch)||null}
async function lobbyCall(aktion='liste',tisch=null,groesse=null,modus=null){
  const epoch=authGeneration,params={p_aktion:aktion};if(tisch!==null)params.p_tisch=tisch;if(groesse!==null)params.p_groesse=groesse;if(modus!==null)params.p_modus=modus;
  const {data,error}=await supabase.rpc('skat_lobby',params);checkEpoch(epoch);
  if(error)throw Error(error.message||'Die Tischverwaltung ist nicht erreichbar.');
  if(!data||!Array.isArray(data.tische))throw Error('Ungültige Antwort der Tischverwaltung.');
  lobby=data;return data;
}
async function edgeCall(body){
  const epoch=authGeneration;
  const {data,error}=await supabase.functions.invoke('skat-spiel',{body});checkEpoch(epoch);
  if(error){
    let payload=null,status=null;
    try{const response=error.context;status=response?.status??null;if(typeof response?.json==='function')payload=await response.json()}catch{}
    const msg=payload?.fehler||(status===401?'Anmeldung abgelaufen. Bitte erneut anmelden.':'Spielserver nicht erreichbar.');
    const err=Error(msg+(status?' ('+status+')':''));err.status=status;err.code=payload?.code;throw err;
  }
  if(!data||typeof data!=='object')throw Error('Ungültige Antwort des Spielservers.');
  if(data.tisch){
    const vorher=snapshot?.partie; snapshot=data.tisch;spielTon(vorher,snapshot.partie);grussEnd=performance.now();const g=snapshot.partie,id=g?.id??null;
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
  const g=gameMode?snapshot?.partie:null,actor=Number.isInteger(g?.amZug)?g.spieler?.[g.amZug]:null;
  let delay=failures?Math.min(12000,3500+failures*1500):
    gameMode&&g&&!g.beendet?(g.status==='stichende'?950:g.status==='spielauswertung'?1500:actor?.ki||actor?.kiVertretung?850:actor?.binIch?2300:1500):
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
  manual(async()=>{let r=await edgeCall({aktion:'starten',tisch_id:id});if(r.ok&&snapshot?.partie){gameMode=true;$('scoreList').open=false}else await lobbyCall()})
}
function backToLobby(){
  manual(async()=>{gameMode=false;snapshot=null;shownVersion=null;clockSync=null;await lobbyCall();if(currentTable()?.status==='spielt'){await edgeCall({aktion:'laden',tisch_id:currentTable().id});gameMode=!!snapshot?.partie}})
}


function lobbyRender(){
  for(const id of ['createTable','sizeChoice','modeChoice'])$(id).disabled=manualPending||lobby.mein_tisch!==null;
  const tables=$('tables');tables.replaceChildren();
  if(!lobby.tische.length){tables.append(el('div','panel','Noch kein Skattisch geöffnet. Eröffne einen Tisch mit drei oder vier Spielern!'));return}
  for(const t of lobby.tische){
    const mine=t.id===lobby.mein_tisch,own=t.sitze.find(s=>s.bin_ich),full=t.sitze.length>=t.groesse;
    const panel=el('section','lobby-tisch'+(mine?' mine':''));
    const title=el('div','tisch-title');title.append(el('h3','','Skattisch '+t.id+' · '+t.groesse+'er'),el('span','',t.sitze.length+'/'+t.groesse));panel.append(title,el('p','table-mode',modusName(t.modus)+' · '+SERIE[t.modus]*t.groesse+' Einzelspiele'));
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
        actions.append(button('🃏 Serie starten','primary',()=>startTisch(t.id),manualPending||!allReady||t.blockiert));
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


const SERIE={kurz:3,normal:6,lang:9},MODUS={kurz:'Kurz',normal:'Normal',lang:'Lang'};
const SUITS=['♣','♠','♥','♦'],SUITNAMES=['Kreuz','Pik','Herz','Karo'],RANKS=['7','8','9','B','D','K','10','A'];
const RN=['Sieben','Acht','Neun','Bube','Dame','König','Zehn','Ass'];
let pressedCards=new Set(),choiceKey='',lastOwnTurn='',lastCardCount=0,netGameKey='',inited=false;
function modusName(m){return MODUS[m]||'Skat'}
function signed(n){return (n>0?'+':'')+fmt(n)}
function seriesChoice(){const m=$('modeChoice').value,n=Number($('sizeChoice').value);$('seriesInfo').textContent=SERIE[m]+' Runden = '+SERIE[m]*n+' Einzelspiele'}
function trump(c,contract){return !!contract&&contract.spiel!=='null'&&(c%8===3||contract.spiel===['kreuz','pik','herz','karo'][Math.floor(c/8)])}
function sortCards(cards,c){
  const rank=c?.spiel==='null'?[0,1,2,4,5,6,3,7]:[0,1,2,3,4,5,6,7];
  return cards.slice().sort((a,b)=>{
    const ta=trump(a,c),tb=trump(b,c);
    if(ta!==tb)return ta?-1:1;
    if(ta&&tb){if(a%8===3&&b%8!==3)return -1;if(b%8===3&&a%8!==3)return 1;if(a%8===3&&b%8===3)return a-b;return rank[b%8]-rank[a%8];}
    if(!c&&(a%8===3)!==(b%8===3))return a%8===3?-1:1;
    return Math.floor(a/8)-Math.floor(b/8)||rank[b%8]-rank[a%8];
  });
}
function card(c,contract,opts={}){
  const f=Math.floor(c/8),r=c%8,interactive=typeof opts.onClick==='function';
  const node=el(interactive?'button':'div','card'+(f>=2?' red':'')+(trump(c,contract)?' trump':'')+(opts.tiny?' tiny':'')+(opts.selected?' selected':'')+(interactive?' allowed':'')+(opts.dim?' unavailable':''));
  if(interactive){node.type='button';node.disabled=manualPending;node.onclick=opts.onClick;if(opts.selectable)node.setAttribute('aria-pressed',String(!!opts.selected));}
  node.setAttribute('aria-label',SUITNAMES[f]+' '+RN[r]+(trump(c,contract)?', Trumpf':''));
  node.append(el('span','rank',RANKS[r]),el('span','suit',SUITS[f]));if(trump(c,contract))node.append(el('span','trump-mark','T'));
  return node;
}
function playAction(zug,args={}){
  const s=snapshot,g=s?.partie;if(!g||g.beendet||g.abgebrochen||manualPending)return;
  void window.gerstengrussTon?.unlock();
  manual(()=>edgeCall({aktion:'zug',tisch_id:s.tisch_id,partie_id:g.id,version:g.version,zug,...args}));
}
function reclaimPlace(){const g=snapshot?.partie;if(g?.can?.zurueck)manual(async()=>{const r=await edgeCall({aktion:'zurueck',tisch_id:snapshot.tisch_id,partie_id:g.id});if(r.ok)showMessage('Du spielst wieder selbst!');})}
function spielTon(prev,g){
  if(!g||g.abgebrochen||document.hidden)return;
  // Compare only public state. A completed trick contains the just-played third card.
  const cards=(g.status==='stichende'?(g.stichNr||0)*3:((g.stichNr||1)-1)*3+(g.stich?.length||0));
  const key=g.id+':'+g.nummer;
  if(netGameKey===key&&prev&&prev.version!==g.version&&cards>lastCardCount&&['spielen','stichende'].includes(g.status))void window.gerstengrussTon?.play('karte');
  netGameKey=key;lastCardCount=cards;
  const own=g.amZug===g.platz&&!g.beendet&&!g.can?.zurueck,turn=own?[g.id,g.nummer,g.status,g.auktion?.stage,g.auktion?.pending,g.stichNr,g.stich?.length].join(':'):'';
  if(turn&&turn!==lastOwnTurn)void window.gerstengrussTon?.play('dran');
  lastOwnTurn=turn;
}
function role(g,p){
  const a=[];if(p.platz===g.geber)a.push(g.spieler.length===4?'Geber · setzt aus':'Geber');
  if(p.platz===g.allein&&!g.optional)a.push('Alleinspieler');else if(g.allein!==null&&!g.optional&&g.order.includes(p.platz))a.push('Gegenspieler');
  if(g.status==='reizen'||g.status==='skatwahl'&&g.optional){const idx=g.order.indexOf(p.platz);if(idx>=0)a.push(['Vorhand','Mittelhand','Hinterhand'][idx])}
  return a.join(' · ');
}
function seatView(g,p){
  const seat=el('div','seat'+(p.platz===g.amZug?' active':''));
  seat.append(spielbildName(el('strong','name'),p,p.name,p.ki||p.kiVertretung?'🤖 ':''),el('small','',p.ki?'KI-Spieler':p.kiVertretung?'KI-Vertretung':'Mitspieler'),el('div','score',signed(p.punkte)),el('div','role',role(g,p)));
  if(p.karten){const backs=el('div','backs');backs.setAttribute('aria-label',p.karten+' Karten');for(let i=0;i<Math.min(p.karten,10);i++)backs.append(el('span','back'));seat.append(backs)}
  return seat;
}
function trickView(target,items,g,winner){
  target.replaceChildren();
  for(const x of items||[]){const node=el('div','trickitem');node.append(el('span','who',(x.platz===winner?'✓ ':'')+(x.platz===g.platz?'Du':g.spieler[x.platz]?.name||'Spieler')),card(x.karte,g.contract,{tiny:true}));target.append(node);}
}
function statusInfo(g){
  if(g.beendet)return ['🏆 '+(g.spieler[g.sieger]?.name||'')+' gewinnt!','Serie beendet','done'];
  if(g.can?.zurueck)return ['Die KI vertritt dich','Du kannst deinen Platz jederzeit zurückholen.','other'];
  if(g.status==='stichende')return [(g.letzterStich?.sieger===g.platz?'Du machst':g.spieler[g.letzterStich?.sieger]?.name+' macht')+' Stich '+g.stichNr,'Nächster Stich folgt.','done'];
  if(g.status==='spielauswertung')return [g.result?.eingepasst?'Eingepasst':(g.result?.gewonnen?'Spiel gewonnen':'Spiel verloren'),'Ergebnis · nächstes Spiel folgt.','done'];
  const own=g.amZug===g.platz,p=g.spieler[g.amZug],who=own?'🔔 DU BIST DRAN!':(p?.name||'Mitspieler')+(p?.ki||p?.kiVertretung?' (KI)':'')+' ist dran';
  const detail={reizen:g.auktion?.stage==='halten'?'Reizwert '+g.auktion.pending+' halten oder passen':'Bieten oder passen',skatwahl:g.optional?'Spielen oder einpassen':'Skat aufnehmen oder Hand',druecken:'Genau zwei Karten drücken',ansage:'Spiel ansagen',spielen:'Karte ausspielen oder bedienen'}[g.status]||'';
  return [who,detail,own?'you':'other'];
}
function paintClock(){
  const g=snapshot?.partie,clock=g?.turnClock,c=clockSync,show=!!(gameMode&&g&&!g.beendet&&clock&&c&&c.id===g.id&&c.key===clock.key);
  const badge=$('turnSeconds');badge.hidden=!show;
  if(show){const secs=Math.max(0,Math.ceil((c.end-performance.now())/1000));badge.textContent=secs+' s';$('status').classList.toggle('urgent',g.amZug===g.platz&&secs<=10);}
  else $('status').classList.remove('urgent');
}
function punkteName(g){return g.wertung==='klassisch'?'Spielpunkte':'Listenpunkte'}
function tableList(g){
  $('scoreRule').textContent=g.wertung==='klassisch'?'Klassische Spielpunkte: Gewonnen = Spielwert, verloren = doppelter Spielwert als Minus. Alle anderen erhalten 0.':'Diese bereits laufende Serie behält die bisherige Turnierwertung mit Zusatzpunkten.';
  const tr=el('tr');tr.append(el('th','','Spiel'),el('th','','Ansage'));
  for(const p of g.spieler){const th=el('th','',p.binIch?'Du':p.name);th.title=p.name;tr.append(th)}
  $('listHead').replaceChildren(tr);
  const rows=(g.liste||[]).map(r=>{const row=el('tr');const desc=r.eingepasst?'Eingepasst':(g.spieler[r.allein]?.name||'')+' · '+contractLabel(r.contract)+(r.ueberreizt?' · überreizt':'');
    row.append(el('td','',r.nummer),el('td','',desc));r.delta.forEach(x=>row.append(el('td','',signed(x))));return row;});
  const total=el('tr');total.append(el('th','','Σ'),el('th','',punkteName(g)));g.spieler.forEach(p=>total.append(el('th','',signed(p.punkte))));
  $('listBody').replaceChildren(...rows,total);
}
function contractLabel(c){if(!c)return '–';const n=({kreuz:'Kreuz',pik:'Pik',herz:'Herz',karo:'Karo',grand:'Grand',null:'Null'})[c.spiel]||'';return n+(c.stufe==='ouvert'?' ouvert':'')+(c.hand?' Hand':'')+(c.stufe==='schneider'?' Schneider angesagt':c.stufe==='schwarz'?' Schwarz angesagt':'')}
function resultRender(g){
  const box=$('result');box.replaceChildren();box.hidden=!(g.status==='spielauswertung'||g.beendet);
  if(box.hidden)return;
  if(g.beendet){
    box.append(el('h3','','🏆 '+g.spieler[g.sieger]?.name+' gewinnt die Serie!'));
    (g.platzierungen||[]).forEach((p,i)=>box.append(el('p','',i+1+'. '+g.spieler[p].name+' · '+signed(g.spieler[p].punkte)+' '+punkteName(g))));
    box.append(el('p','','Kein Bier wurde abgebucht.'));return;
  }
  const r=g.result;
  if(r?.eingepasst){box.append(el('h3','','Alle passen'),el('p','','0 Punkte · nächster Geber.'));return;}
  if(!r)return;
  box.append(el('h3','',g.spieler[r.allein].name+' · '+contractLabel(r.contract)),el('p','',(r.gewonnen?'Gewonnen':'Verloren')+(r.ueberreizt?' · überreizt':'')+(r.augen===null?' · '+r.sticheAllein+' Stiche':' · '+r.augen+' Augen')));
  const sp=r.spitzen?(r.spitzen.mit?'Mit ':'Ohne ')+r.spitzen.anzahl+' · Faktor '+r.faktor+' · ':'';
  box.append(el('p','',sp+'Spielpunkte '+signed(r.spielpunkte)+' · Reizwert '+r.reizwert));
  if(g.wertung!=='klassisch')box.append(el('p','',g.spieler.map((p,i)=>p.name+' '+signed(r.delta[i])).join(' · ')+' Listenpunkte'));
  if(g.skat?.length){const line=el('div','openhand');line.append(el('span','','Skat:'));g.skat.forEach(c=>line.append(card(c,g.contract)));box.append(line)}
}
function decisionRender(g){
  const d=$('decision'),oldBid=d.querySelector('#bidChoice')?.value,oldContract=d.querySelector('#contractChoice')?.value;
  d.replaceChildren();const can=g.can||{};
  $('help').textContent='';
  const b=(label,cls,move,args={})=>button(label,cls,()=>playAction(move,args),manualPending);
  if(can.zurueck){d.append(button('Wieder selbst spielen','primary wide',reclaimPlace,manualPending));return;}
  if(can.bieten){
    if(g.optionen.reizwerte.length){const select=el('select');select.id='bidChoice';select.setAttribute('aria-label','Reizwert wählen');
      g.optionen.reizwerte.forEach(v=>{const opt=el('option','',v);opt.value=String(v);select.append(opt)});select.value=g.optionen.reizwerte.includes(Number(oldBid))?oldBid:String(g.optionen.reizwerte[0]);select.disabled=manualPending;
      d.append(select,button('Reizen','primary',()=>playAction('bieten',{wert:Number(select.value)}),manualPending));}
    d.append(b('Passen','danger','passen'));
  }else if(can.halten){d.append(b(g.auktion.pending+' halten','primary','halten'),b('Passen','danger','passen'));}
  else if(can.aufnehmen){d.append(b('Skat aufnehmen','primary','aufnehmen'),b('Hand spielen','secondary','hand'));if(can.passen)d.append(b('Einpassen','danger','passen'));}
  else if(can.druecken){d.append(button('Zwei Karten drücken ('+pressedCards.size+'/2)','primary wide',()=>playAction('druecken',{karten:[...pressedCards]}),manualPending||pressedCards.size!==2));$('help').textContent='Tippe zwei Karten an. Erneut antippen hebt die Auswahl auf.';}
  else if(can.ansage){
    const select=el('select');select.id='contractChoice';select.setAttribute('aria-label','Spielansage');
    const placeholder=el('option','','Spiel wählen …');placeholder.value='';select.append(placeholder);
    for(const c of g.optionen.ansagen){const op=el('option','',c.label);op.value=c.spiel+':'+c.stufe;select.append(op)}
    select.value=g.optionen.ansagen.some(x=>x.spiel+':'+x.stufe===oldContract)?oldContract:'';
    select.disabled=manualPending;
    const go=button('Ansagen','primary',()=>{const [spiel,stufe]=select.value.split(':');if(spiel&&stufe)playAction('ansagen',{spiel,stufe})},manualPending||!select.value);
    select.onchange=()=>{go.disabled=manualPending||!select.value};d.append(select,go);$('help').textContent='Reizwert '+g.reizwert+' · Wähle dein Spiel. Die Ansage ist endgültig.';
  }else if(can.karte){$('help').textContent='Tippe eine zulässige Karte an. Du musst Farbe oder Trumpf bedienen, wenn du kannst.';}
  else if(g.beendet){d.append(button('Zurück zu den Tischen','primary wide',backToLobby,manualPending))}
  else if(g.spieler.length===4&&g.platz===g.geber){$('help').textContent='Du bist der Geber und setzt bei diesem Einzelspiel aus.';}
}
function handRender(g){
  const target=$('hand'),key=[g.id,g.nummer,g.status].join(':');
  if(choiceKey!==key){choiceKey=key;pressedCards.clear()}
  pressedCards=new Set([...pressedCards].filter(c=>g.eigeneKarten.includes(c)));
  target.replaceChildren();
  if(!g.eigeneKarten.length){target.classList.add('empty');return;}target.classList.remove('empty');
  const can=g.can||{},legal=new Set(g.optionen?.karten||[]);
  for(const c of sortCards(g.eigeneKarten,g.contract)){
    let opts={};
    if(can.druecken){opts={selected:pressedCards.has(c),selectable:true,onClick:()=>{
      if(manualPending)return;
      if(pressedCards.has(c))pressedCards.delete(c);else if(pressedCards.size<2)pressedCards.add(c);
      handRender(g);decisionRender(g);
    }}}
    else if(can.karte){opts=legal.has(c)?{onClick:()=>playAction('karte',{karte:c})}:{dim:true};}
    target.append(card(c,g.contract,opts));
  }
}
function clearPrivateGame(){
  choiceKey='';pressedCards.clear();lastOwnTurn='';netGameKey='';
  for(const id of ['hand','openHand','trick','result','listBody','listHead','opponents','lastTrickCards','centerMeta','decision','history'])$(id).replaceChildren();
  for(const id of ['ownName','ownScore','statusText','statusDetail','openLabel','grussText','help','seriesMeta','tableMeta'])$(id).textContent='';
}
function gameRender(){
  const g=snapshot?.partie;
  $('leaveButton').hidden=false;
  if(!g||g.abgebrochen){
    clearPrivateGame();
    $('table').hidden=true;$('game-meta').hidden=true;$('scoreList').hidden=true;$('grussPanel').hidden=true;$('result').hidden=true;$('lastTrick').hidden=true;
    $('status').className='status done';$('statusText').textContent='Übungsserie beendet oder abgebrochen.';$('statusDetail').textContent='Kein Bier wurde abgebucht.';$('turnSeconds').hidden=true;
    $('decision').replaceChildren(button('Zurück zu den Tischen','primary wide',backToLobby,manualPending));$('help').textContent='';$('history').replaceChildren();$('leaveButton').hidden=true;return;
  }
  $('table').hidden=false;$('game-meta').hidden=false;$('scoreList').hidden=false;$('leaveButton').hidden=g.beendet;
  $('seriesMeta').textContent='Runde '+g.runde+'/'+g.rundenLimit+' · Spiel '+g.nummer+'/'+g.spielLimit;
  $('tableMeta').textContent='Tisch '+snapshot.tisch_id+' · '+modusName(g.modus)+(g.wertung==='klassisch'?'':' · Bisherige Wertung');
  const [title,detail,kind]=statusInfo(g);$('status').className='status '+kind;$('statusText').textContent=title;$('statusDetail').textContent=detail;
  const others=g.spieler.filter(p=>!p.binIch).sort((a,b)=>(a.platz-g.platz+g.spieler.length)%g.spieler.length-(b.platz-g.platz+g.spieler.length)%g.spieler.length);
  $('opponents').className='opponents'+(others.length===2?' two':'');$('opponents').replaceChildren(...others.map(p=>seatView(g,p)));
  const own=g.spieler[g.platz];spielbildName($('ownName'),own,'Du · '+own.name+(role(g,own)?' · '+role(g,own):''),own.ki||own.kiVertretung?'🤖 ':'');$('ownScore').textContent=signed(own.punkte)+' Pkt.';
  const center=$('centerMeta');center.replaceChildren(el('strong','',g.contract?g.contract.label:g.auktion?.pending??(g.auktion?.held||g.reizwert||'Skat')));
  if(g.contract)center.append(el('small','','Reizwert '+g.reizwert),el('small','','Stich '+g.stichNr+'/10'));
  else if(g.status==='reizen')center.append(el('small','','Reizen'),el('small','','Skat · 2 Karten'));
  else center.append(el('small','','Reizwert '+g.reizwert));
  const trick=g.status==='stichende'?g.letzterStich?.karten:g.stich;
  trickView($('trick'),trick,g,g.status==='stichende'?g.letzterStich?.sieger:null);
  $('openCards').hidden=!g.offeneKarten?.length;$('openLabel').textContent=(g.spieler[g.allein]?.name||'')+' · Offene Karten';
  $('openHand').replaceChildren(...sortCards(g.offeneKarten||[],g.contract).map(c=>card(c,g.contract)));
  $('lastTrick').hidden=g.status==='stichende'||!g.letzterStich||g.beendet;
  if(!$('lastTrick').hidden)trickView($('lastTrickCards'),g.letzterStich.karten,g,g.letzterStich.sieger);else $('lastTrickCards').replaceChildren();
  handRender(g);decisionRender(g);resultRender(g);tableList(g);$('history').replaceChildren(...(g.log||[]).map(x=>el('li','',x)));
  $('grussPanel').hidden=!snapshot.kann_gruss;
  for(const b of $('grussButtons').querySelectorAll('button'))b.disabled=manualPending;
  $('leaveButton').disabled=manualPending;paintClock();paintGruesse();
}

// Profilbilder sind ausschließlich eine optionale Anzeige: kein Warten auf
// Bilder beim Spielzug, keine Änderung an den Spielserver-Aufrufen.
const SPIELBILDER_SPIEL='skat';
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
  const inGame=!!member&&gameMode;spielbildSync(inGame);$('loginPanel').hidden=!!member||!inited;$('lobby').hidden=!member||inGame;$('game').hidden=!inGame;
  if(inGame&&!wasInGame)window.scrollTo(0,0);
  if(!inGame&&wasInGame)clearPrivateGame();
  wasInGame=inGame;document.body.setAttribute('aria-busy',String(manualPending));paintNotice();
  if(inGame){const g=snapshot?.partie,key=[snapshot?.tisch_id,g?.id,g?.version,g?.platz,!!g?.abgebrochen,!!g?.beendet,manualPending,!!snapshot?.kann_gruss].join(':');
    if(renderedGameKey!==key){renderedGameKey=key;gameRender()}else{paintClock();paintGruesse()}}
  else{renderedGameKey=null;if(member)lobbyRender()}
}
async function init(){
  const epoch=++authGeneration;clearTimeout(timer);
  try{
    const {data,error}=await supabase.auth.getUser();if(epoch!==authGeneration)return;inited=true;
    member=error?null:data?.user||null;
    if(!member){showMessage('Bitte melde dich mit deinem Gerstengruss-Konto an.',false,Infinity);render();return}
    lobby={mein_tisch:null,tische:[]};snapshot=null;gameMode=false;shownVersion=null;clockSync=null;showMessage('');render();pollOnce();
  }catch{if(epoch===authGeneration){inited=true;member=null;showMessage('Anmeldung konnte nicht geprüft werden.',true,Infinity);render()}}
}
$('createTable').onclick=()=>lobbyAction('erstellen',null,Number($('sizeChoice').value),$('modeChoice').value);
$('sizeChoice').onchange=seriesChoice;$('modeChoice').onchange=seriesChoice;seriesChoice();
$('leaveButton').onclick=()=>{
  const g=snapshot?.partie;if(!g||g.beendet||g.abgebrochen){backToLobby();return}
  if(!confirm('Diese Übungsserie für alle am Tisch abbrechen? Es wird kein Bier abgebucht.'))return;
  manual(()=>edgeCall({aktion:'abbrechen',tisch_id:snapshot.tisch_id,partie_id:g.id}))
};
supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'){++authGeneration;member=null;clearTimeout(timer);snapshot=null;gameMode=false;lobby={mein_tisch:null,tische:[]};showMessage('Bitte erneut anmelden.',false,Infinity);render()}
  else if(event==='SIGNED_IN'&&session?.user&&session.user.id!==member?.id)setTimeout(init,0)
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else pollOnce()});
window.addEventListener('online',()=>{showMessage('');pollOnce()});
window.addEventListener('offline',()=>showMessage('Verbindung unterbrochen. Sobald du wieder online bist, kannst du weiterspielen oder deinen Platz zurückholen.',true,Infinity));
for(const [code,label] of Object.entries(GRUESSE))$('grussButtons').append(button(label,'',()=>{if(snapshot?.partie&&snapshot.kann_gruss)manual(()=>edgeCall({aktion:'gruss',tisch_id:snapshot.tisch_id,partie_id:snapshot.partie.id,gruss:code}))}));
setInterval(()=>{if(!document.hidden){paintClock();paintNotice();paintGruesse()}},250);
render();init();
