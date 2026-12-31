import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://ipvgikposcbwpbwehpbw.supabase.co","sb_publishable_9_cje1CsYa1WjgByeiLolQ_tablDBPZ");
const $=id=>document.getElementById(id);
const games=[
  {id:"tuppen",title:"🃏 Tuppen",sizes:[4],success:"Nicht verloren",loss:"Verloren"},
  {id:"skat",title:"🃏 Skat",sizes:[3,4],success:"Siege",loss:"Niederlagen"},
  {id:"42/18",title:"🎲 42/18",sizes:[3,4],success:"Nicht verloren",loss:"Verloren"},
  {id:"10000",title:"🎲 10.000",sizes:[2,3,4],success:"Siege",loss:"Niederlagen"},
  {id:"maexchen",title:"🎲 Mäxchen",sizes:[3,4,5,6],success:"Siege",loss:"Niederlagen"},
  {id:"dart_301_do",title:"🎯 Dart 301 · Double Out",sizes:[2,3,4],success:"Siege",loss:"Niederlagen",dart:true},
  {id:"dart_301_mo",title:"🎯 Dart 301 · Master Out",sizes:[2,3,4],success:"Siege",loss:"Niederlagen",dart:true},
  {id:"dart_501_do",title:"🎯 Dart 501 · Double Out",sizes:[2,3,4],success:"Siege",loss:"Niederlagen",dart:true},
  {id:"dart_501_mo",title:"🎯 Dart 501 · Master Out",sizes:[2,3,4],success:"Siege",loss:"Niederlagen",dart:true},
  {id:"cricket",title:"🎯 Klassisches Cricket",sizes:[2,3,4],success:"Siege",loss:"Niederlagen"},
  {id:"bob27",title:"🎯 Bob’s 27",sizes:[1,2,3,4],success:"Siege / geschafft",loss:"Niederlagen",bob27:true},
  {id:"billard",title:"🎱 Billard – 8-Ball",sizes:[2],success:"Siege",loss:"Niederlagen",billard:true},
  {id:"schafkopf",title:"🃏 Schafkopf",sizes:[4],success:"Seriensiege",loss:"Niederlagen",schafkopf:true},
  {id:"doppelkopf",title:"🃏 Doppelkopf (Lernversion)",sizes:[4],success:"Seriensiege",loss:"Niederlagen",schafkopf:true},
  {id:"kegeln_volle",title:"🎳 Kegeln – In die Vollen",sizes:[2,3,4,5,6],success:"Siege",loss:"Niederlagen"},
  {id:"kegeln_abraeumen",title:"🎳 Kegeln – Abräumen",sizes:[2,3,4,5,6],success:"Siege",loss:"Niederlagen"}
];
const dartCategories={siege:"Siege","180er":"180er",high_finishes:"High Finishes",high_finish:"Punkte",short_games:"Short Games",short_game:"Darts"};
const opponents={solo:"Einzeltraining",ki:"Nur KI-Gegner",menschen:"Nur echte Spieler",gemischt:"Menschen & KI",unbekannt:"Unbekannte Besetzung"};
const num=new Intl.NumberFormat("de-DE");
const decimal=new Intl.NumberFormat("de-DE",{maximumFractionDigits:1});
let member=null,epoch=0,request=0,privateData=null,view="rank",busy=false,loading=false,rankCounting=false,rankCounted=false,privateCounted=false;
function e(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=String(text);return el}
function n(v){const x=typeof v==="string"&&/^\d+$/.test(v)?Number(v):v;if(!Number.isSafeInteger(x)||x<0)throw Error("Ungültige Statistikzahl.");return x;}
function scoreLabel(label){return label==="Nicht verloren"||label==="Verloren"?label.toLowerCase():label;}
function game(){return games.find(g=>g.id===$("rank-game").value)||games[0]}
const keys=["beendet","erfolg","verlust","abbruch","unbekannt","rang_spiele","rang_erfolg"];
function parsePrivate(d){
  if(!d||!Array.isArray(d.statistik)||!d.freigaben||typeof d.freigaben!=="object"||Array.isArray(d.freigaben))throw Error("Ungültige Statistikantwort.");
  return {statistik:d.statistik.map(r=>{
    const row={spielart:r.spielart,gegner:r.gegner,groesse:n(r.groesse)};
    for(const k of keys)row[k]=n(r[k]);
    if(row.erfolg+row.verlust+row.unbekannt!==row.beendet||row.rang_spiele>row.erfolg+row.verlust||row.rang_erfolg>row.erfolg||row.rang_erfolg>row.rang_spiele)throw Error("Ungültiges Spielergebnis.");
    return row;
  }),freigaben:Object.fromEntries(games.filter(g=>typeof d.freigaben[g.id]==="string").map(g=>[g.id,d.freigaben[g.id]]))};
}
function sum(rows){const totals=Object.fromEntries(keys.map(k=>[k,0]));for(const r of rows)for(const k of keys)totals[k]+=r[k];return totals}
function kpi(label,value){const el=e("div","kpi");el.append(e("strong","",num.format(value)),e("span","",label));return el}
function recordKpi(label,value){const el=e("div","kpi");el.append(e("strong","",value===null?"–":num.format(value)),e("span","",label));return el}
function dartPrivate(g,article){
  if(privateData.dartBestError){article.append(e("p","muted","Dart-Bestleistungen konnten nicht geladen werden."));return}
  const rows=(privateData.dartBest||[]).filter(r=>r.spielart===g.id);
  const hits=key=>rows.reduce((s,r)=>s+n(r[key]),0);
  const record=(key,fn)=>{const a=rows.map(r=>r[key]).filter(v=>v!==null&&v!==undefined).map(n);return a.length?fn(...a):null};
  const grid=e("div","kpis");grid.append(kpi("180er",hits("hundertachtzig")),kpi("High Finishes (>100)",hits("high_finishes")),recordKpi("Höchstes Finish",record("high_finish",Math.max)),kpi("Short Games (<19)",hits("short_games")),recordKpi("Kürzestes Leg (Darts)",record("short_game",Math.min)));
  article.append(e("h4","","Deine Bestleistungen"),grid,e("p","muted","Abgeschlossene Legs ohne eigene KI-Übernahme; alle KI-Stufen."));
}
function card(g,rows){
  const t=sum(rows),article=e("article","game-card"),head=e("div","game-head");
  head.append(e("h3","",g.title));
  if(g.sizes.length){const active=Boolean(privateData.freigaben[g.id]);head.append(e("span","alias-mode"+(active?" open":""),active?"Freigegeben":"Privat"))}
  article.append(head);
  const grid=e("div","kpis");grid.append(kpi("Beendet",t.beendet),kpi(g.success,t.erfolg),kpi(g.loss,t.verlust),kpi("Abgebrochen",t.abbruch));article.append(grid);
  const known=t.erfolg+t.verlust;
  if(known){
    const percent=100*t.erfolg/known,bar=e("div","bar"),fill=e("span");fill.style.width=percent+"%";bar.append(fill);bar.setAttribute("aria-hidden","true");article.append(bar,e("p","muted",decimal.format(percent)+" % "+scoreLabel(g.success)+" (auswertbare Partien)"));
  }
  if(t.unbekannt)article.append(e("p","muted",num.format(t.unbekannt)+" beendete Partien ohne auswertbares Ergebnis."));
  if(!g.bob27)article.append(e("p","muted",num.format(t.rang_spiele)+" rangfähige Partien"+(t.rang_spiele?" · "+num.format(t.rang_erfolg)+" "+scoreLabel(g.success):"")));
  if(g.dart)dartPrivate(g,article);
  if(g.bob27){
    if(privateData.bob27BestError)article.append(e("p","muted","27-Bestleistungen konnten nicht geladen werden."));
    else{
      const data=privateData.bob27Best||[],values=data.map(r=>r.bestwert).filter(v=>v!==null);
      const grid=e("div","kpis");grid.append(recordKpi("Bester vollständiger Durchgang",values.length?Math.max(...values):null),recordKpi("Weiteste Runde / 21",data.length?Math.max(...data.map(r=>r.weiteste_runde)):null),recordKpi("Meiste Doppel-Treffer",data.length?Math.max(...data.map(r=>r.meiste_treffer)):null));
      article.append(e("h4","","Deine persönlichen Bestleistungen"),grid,e("p","muted",num.format(data.reduce((sum,row)=>sum+n(row.rang_spiele),0))+" rangfähige 27-Partien. Ohne eigene KI-Übernahme. Eine Bestpunktzahl zählt nur nach sämtlichen 21 Aufnahmen mit positivem Endstand."));
    }
  }
  if(rows.length){
    const detail=e("details"),list=e("div","group-list");detail.append(e("summary","","Nach Gegnern und Tischgröße"));
    for(const r of rows){
      const gr=e("div","group");
      gr.append(e("div","group-title",(g.bob27&&r.groesse===1?"Einzeltraining":(opponents[r.gegner]||"Unbekannt")+(r.groesse?" · "+r.groesse+" Plätze":""))));
      gr.append(e("p","",num.format(r.beendet)+" beendet · "+num.format(r.erfolg)+" "+scoreLabel(g.success)+" · "+num.format(r.verlust)+" "+scoreLabel(g.loss)));
      gr.append(e("p","",num.format(r.abbruch)+" abgebrochen"+(g.bob27?"":" · "+num.format(r.rang_spiele)+" rangfähig")+(r.unbekannt?" · "+r.unbekannt+" ohne Ergebnis":"")));
      list.append(gr);
    }
    detail.append(list);article.append(detail);
  }else article.append(e("p","muted","Noch keine abgeschlossenen oder abgebrochenen Partien."));
  if(g.sizes.length){
    const btn=e("button","rank-open","🏆 Rangliste ansehen");btn.type="button";
    btn.addEventListener("click",()=>openGameRank(g,rows));
    article.append(btn);
  }
  return article;
}
function renderPrivate(){
  const cards=games.map(g=>card(g,privateData.statistik.filter(r=>r.spielart===g.id)));
  const old=privateData.statistik.filter(r=>r.spielart==="kegeln_unbekannt");
  if(old.length)cards.push(card({id:"kegeln_unbekannt",title:"🎳 Kegeln – Modus unbekannt",success:"Siege",loss:"Niederlagen",sizes:[]},old));
  $("private-cards").replaceChildren(...cards);
}
function setControls(){
  $("reload").disabled=busy||loading;
  $("tab-private").disabled=busy||loading;$("tab-rank").disabled=busy||loading;
  for(const id of ["rank-game","rank-opponents","rank-size","dart-rank-category","bob27-rank-category","alias","consent-check","consent-save","consent-revoke"])$(id).disabled=busy||loading;
}
function status(text){$("status").textContent=text}
function consentMessage(text){$("consent-message").textContent=text}
function renderConsent(){
  const g=game(),alias=privateData?.freigaben[g.id]||"";
  $("consent-state").textContent=g.title+" · "+(alias?"Freigegeben als „"+alias+"“":"Du nimmst nicht teil.");
  $("alias").value=alias;$("consent-check").checked=false;
  $("consent-check-label").hidden=Boolean(alias);$("consent-check").required=!alias;
  $("consent-save").textContent=alias?"Ranglistennamen ändern":"Teilnahme freigeben";
  $("consent-revoke").hidden=!alias;
  $("consent-note").textContent=g.bob27?"Die Freigabe gilt für Gewinne und Bestpunktzahlen bei 27, in allen Gegnergruppen einschließlich Einzeltraining. Dein gewählter Name und das jeweilige Ergebnis werden für Mitglieder sichtbar. Widerruf jederzeit möglich.":g.dart?"Die Freigabe gilt für diese Dartvariante, alle sechs Bestenlisten sowie alle Gegnergruppen und Tischgrößen. Mitglieder sehen deinen gewählten Namen, deine Platzierung und das Ergebnis der gewählten Kategorie ab der ersten passenden Leistung. Auch frühere rangfähige Legs zählen. Du kannst die Teilnahme jederzeit beenden.":"Die Freigabe gilt für diese Spielart und alle Tischgrößen und Gegnergruppen. Ab fünf rangfähigen Partien in einer Gruppe können angemeldete Mitglieder deinen gewählten Namen, deine Anzahl an Partien, Erfolge und Quote sehen. Dabei zählen auch rangfähige Partien seit Einführung der Statistik, die vor deiner Freigabe gespielt wurden. Du kannst die Teilnahme jederzeit beenden.";
  $("dart-rank-filter").hidden=!g.dart;$("bob27-rank-filter").hidden=!g.bob27;
}
function syncSizes(){
  const g=game(),prev=Number($("rank-size").value);
  const op=$("rank-opponents"),solo=Array.from(op.options).find(o=>o.value==="solo");
  solo.hidden=!g.bob27;solo.disabled=!g.bob27;
  if(!g.bob27&&op.value==="solo")op.value="ki";
  const mixed=Array.from(op.options).find(o=>o.value==="gemischt");
  if(mixed){mixed.hidden=!!g.billard;mixed.disabled=!!g.billard}
  if(g.billard&&op.value==="gemischt")op.value="ki";
  const sizes=g.sizes.filter(size=>g.bob27?(op.value==="solo"?size===1:size>1&&(op.value!=="gemischt"||size>=3)):(op.value!=="gemischt"||size>=3));
  $("rank-size").replaceChildren(...sizes.map(s=>{const el=e("option","",s===1?"Einzeltraining":s+" Plätze");el.value=String(s);return el;}));
  $("rank-size").value=String(sizes.includes(prev)?prev:sizes[0]);
}
function rankRule(){
  const g=game();$("dart-rank-filter").hidden=!g.dart;$("bob27-rank-filter").hidden=!g.bob27;
  if(g.bob27){$("rank-rule").textContent="Ab der ersten passenden Leistung. Getrennt nach Einzeltraining, Gegnergruppe und Tischgröße. Nur faire Partien ohne KI-Übernahme; mit KI Stufe Mittel. Höchste Punktzahl zählt nach allen 21 Aufnahmen im Plus.";return}
  if(g.schafkopf){$("rank-rule").textContent="Mindestens 5 vergleichbare abgeschlossene Vierer-Serien ohne KI-Übernahme; bei KI nur Stufe Mittel. Gemeinsame Seriensiege bei Gleichstand. Sortiert nach Siegquote.";return}
  if(g.billard){$("rank-rule").textContent="Mindestens 5 vergleichbare, beendete Partien ohne KI-Übernahme. Getrennt nach Mensch oder KI (nur Stufe Mittel). Sortiert nach Siegquote, bei gleicher Quote nach Anzahl der Partien.";return}
  if(g.dart){$("rank-rule").textContent="Ab der ersten passenden Leistung. Nur vergleichbare Legs ohne KI-Übernahme eines echten Spielers; bei KI-Gegnern Stufe Normal. "+($("dart-rank-category").value==="short_game"?"Weniger Darts sind besser.":"Höherer Wert ist besser.");return}
  $("rank-rule").textContent="Mindestens 5 vergleichbare, beendete Partien ohne KI-Übernahme. Sortiert nach "+(g.success==="Nicht verloren"?"Nicht-verloren-Quote":"Siegquote")+", bei gleicher Quote nach Anzahl der Partien. "+(g.success==="Nicht verloren"?"Bei diesem Spiel verlieren nicht alle Mitspieler; mehrere können in derselben Partie nicht verloren haben.":"");
}
function clearRank(){
  $("rank-list").replaceChildren();$("rank-empty").hidden=true;$("rank-progress").replaceChildren();
  $("rank-table").hidden=true;$("rank-own").hidden=true;$("rank-own").replaceChildren();
}
function rankRow(r,name,meta,value,unit){
  const rank=n(r.rang);if(!rank)throw Error("Ungültiger Rang.");
  const tr=e("tr","rank-row"+(r.mein===true?" mine":"")+(rank===1?" first":""));
  const place=e("td","place",rank+".");
  if(rank<=3){const medal=e("span","medal",["🥇","🥈","🥉"][rank-1]);medal.setAttribute("aria-hidden","true");place.append(medal)}
  const person=e("td");person.append(e("div","rank-name",name+(r.mein===true?" (Du)":"")),e("div","rank-meta",meta));
  const result=e("td","rank-percent",value);result.append(e("span","",unit));
  tr.append(place,person,result);return tr;
}
function showRankTable(nodes,label){
  $("rank-list").append(...nodes);$("rank-value-head").textContent=label;
  $("rank-table").hidden=!nodes.length;$("rank-empty").hidden=!!nodes.length;
}
function showOwnRank(d,progress=null){
  const box=$("rank-own"),own=d.rangliste.find(r=>r.mein===true),alias=privateData?.freigaben[game().id];
  box.hidden=false;
  if(own){
    box.append(e("strong","","Dein Platz: "+num.format(n(own.rang))+"."),e("p","",own.alias+" · Deine Zeile ist grün hervorgehoben."));
  }else if(!alias){
    box.append(e("strong","","Du bist noch nicht in der Rangliste"),e("p","","Deine Ergebnisse sind privat. Wenn du möchtest, kannst du deinen Namen für diese Spielart freigeben."));
    const link=e("a","button primary","Eigenen Namen freigeben");link.href="#consent-title";box.append(link);
  }else{
    box.append(e("strong","","Dein Platz: noch nicht platziert"),e("p","",progress&&progress.own<progress.min?"Für diese Gruppe fehlen noch "+num.format(progress.min-progress.own)+" rangfähige Partien.":"Für diese Auswahl gibt es noch keine Platzierung für dich."));
  }
}
function renderRank(d){
  if(!d||!Array.isArray(d.rangliste))throw Error("Ungültige Rangliste.");
  const min=n(d.minimum), own=n(d.eigene_spiele),count=n(d.anzahl),g=game();
  const nodes=d.rangliste.map(r=>{
    const rank=n(r.rang),played=n(r.spiele),wins=n(r.erfolge),pct=Number(r.quote);
    if(typeof r.alias!=="string"||!Number.isFinite(pct)||pct<0||pct>100||wins>played||played<min)throw Error("Ungültiger Ranglisteneintrag.");
    return rankRow(r,r.alias,num.format(played)+" Partien · "+num.format(wins)+" "+scoreLabel(g.success),decimal.format(pct)+" %","Quote");
  });
  clearRank();showRankTable(nodes,"Quote");showOwnRank(d,{own,min});
  $("rank-progress").append(e("strong","",num.format(own)+" / "+min),e("span","muted",own>=min?"Du erfüllst die Mindestzahl in dieser Gruppe.":"Deine rangfähigen Partien in dieser Gruppe"));
  $("rank-empty").textContent="In dieser Gruppe hat noch niemand zugestimmt und mindestens "+min+" rangfähige Partien beendet.";
  $("rank-status").textContent=count?num.format(count)+" Teilnehmer"+(count>100?" · Top 100 (inkl. Gleichstände) und dein eigener Platz":""):"";
}
function renderDartRank(d,category){
  if(!d||!Array.isArray(d.rangliste)||d.kategorie!==category||!dartCategories[category])throw Error("Ungültige Dart-Rangliste.");
  const count=n(d.anzahl),nodes=d.rangliste.map(r=>{
    const rank=n(r.rang),value=n(r.wert),played=n(r.spiele),wins=n(r.siege);
    if(typeof r.alias!=="string"||!rank||!value||wins>played)throw Error("Ungültiger Ranglisteneintrag.");
    return rankRow(r,r.alias,num.format(played)+" Legs · "+num.format(wins)+" Siege",num.format(value),dartCategories[category]);
  });
  clearRank();showRankTable(nodes,dartCategories[category]);showOwnRank(d);
  $("rank-empty").textContent="Noch keine freigegebene passende Leistung in dieser Gruppe.";
  $("rank-status").textContent=count?num.format(count)+" Teilnehmer"+(count>100?" · Top 100 (inkl. Gleichstände) und dein eigener Platz":""):"";
}
function renderBob27Rank(d,category){
  if(!d||!Array.isArray(d.rangliste)||d.kategorie!==category)throw Error("Ungültige 27-Rangliste.");
  const unit=category==="bestwert"?"Punkte":$("rank-opponents").value==="solo"?"Geschafft":"Siege";
  const nodes=d.rangliste.map(r=>{
    const rank=n(r.rang),value=n(r.wert),played=n(r.spiele),wins=n(r.siege);
    if(typeof r.alias!=="string"||!rank||!value||wins>played)throw Error("Ungültige Platzierung.");
    return rankRow(r,r.alias,num.format(played)+" Partien",num.format(value),unit);
  });
  clearRank();showRankTable(nodes,unit);showOwnRank(d);
  $("rank-empty").textContent="Noch keine freigegebene passende Leistung in dieser Gruppe.";
  const count=n(d.anzahl);$("rank-status").textContent=num.format(count)+" Teilnehmer"+(count>100?" · Top 100 und dein eigener Platz":"");
}
async function loadRank({count=false}={}){
  if(!member||view!=="rank")return;
  const gen=epoch, req=++request;
  const shouldCount=count&&!rankCounted&&!rankCounting;
  if(shouldCount)rankCounting=true;
  const args={p_spielart:game().id,p_gegner:$("rank-opponents").value,p_groesse:Number($("rank-size").value),p_aufruf:shouldCount};
  const isDart=!!game().dart,isBob=!!game().bob27,category=isBob?$("bob27-rank-category").value:$("dart-rank-category").value;
  if(isDart||isBob)args.p_kategorie=category;
  if(isBob)delete args.p_spielart;
  clearRank();rankRule();$("rank-status").textContent="Rangliste wird geladen …";
  try{
    const {data,error}=await supabase.rpc(isBob?"bob27_bestliste":isDart?"dart_bestliste":"spielstatistik_rangliste",args);
    if(gen!==epoch)return;
    if(error)throw error;
    if(shouldCount)rankCounted=true;
    if(req!==request||view!=="rank")return;
    if(isBob)renderBob27Rank(data,category);else if(isDart)renderDartRank(data,category);else renderRank(data);
  }catch(err){
    if(gen===epoch&&req===request&&view==="rank")$("rank-status").textContent=err?.code==="42501"?"Bitte melde dich erneut an.":"Rangliste konnte nicht geladen werden. Bitte aktualisieren.";
  }finally{if(gen===epoch&&shouldCount)rankCounting=false;}
}
async function fetchPrivate(count){
  const {data,error}=await supabase.rpc("spielstatistik_meine",{p_aufruf:count});
  if(error)throw error;
  const parsed=parsePrivate(data);parsed.dartBest=[];
  try{const r=await supabase.rpc("dart_meine_bestleistungen");if(r.error||!Array.isArray(r.data))throw Error("Dart");
    parsed.dartBest=r.data.map(row=>{for(const k of ["siege","spiele","hundertachtzig","high_finishes","short_games"])n(row[k]);for(const k of ["high_finish","short_game"])if(row[k]!==null)n(row[k]);return row;});
  }catch{parsed.dartBestError=true}
  try{const r=await supabase.rpc("bob27_meine_bestleistungen");if(r.error||!Array.isArray(r.data))throw Error("27");parsed.bob27Best=r.data.map(row=>{for(const k of ["siege","spiele","rang_spiele","weiteste_runde","meiste_treffer"])n(row[k]);if(row.bestwert!==null)n(row.bestwert);return row})}catch{parsed.bob27BestError=true}
  return parsed;
}
async function refresh({count=false}={}){
  if(!member||busy||loading)return;
  const gen=epoch;loading=true;++request;setControls();status("Spielstatistik wird geladen …");
  $("reload").hidden=false;
  try{
    const shouldCount=count&&!privateCounted;
    const d=await fetchPrivate(shouldCount);if(gen!==epoch)return;
    if(shouldCount)privateCounted=true;
    privateData=d;renderPrivate();renderConsent();$("content").hidden=false;status("");
    if(view==="rank")await loadRank({count:true});
  }catch(err){
    if(gen===epoch){status(err?.code==="42501"?"Bitte melde dich erneut an.":"Die Spielstatistik konnte nicht geladen werden. Bitte aktualisieren.");$("content").hidden=true;clearRank();}
  }finally{if(gen===epoch){loading=false;setControls();}}
}
function showView(which){
  if(!privateData||busy||loading||view===which)return;
  view=which;
  $("tab-private").setAttribute("aria-pressed",String(which==="private"));
  $("tab-rank").setAttribute("aria-pressed",String(which==="rank"));
  $("private-view").hidden=which!=="private";$("rank-view").hidden=which!=="rank";
  if(which==="rank"){renderConsent();consentMessage("");void loadRank({count:true});}
  else {++request;clearRank();}
}
function openGameRank(g,rows){
  if(!privateData||busy||loading)return;
  $("rank-game").value=g.id;
  const best=rows.filter(r=>g.sizes.includes(r.groesse)&&["ki","menschen","gemischt"].includes(r.gegner)&&!(g.billard&&r.gegner==="gemischt")&&(r.gegner!=="gemischt"||r.groesse>=3)).sort((a,b)=>b.rang_spiele-a.rang_spiele||b.beendet-a.beendet)[0];
  $("rank-opponents").value=best?(g.bob27&&best.groesse===1?"solo":best.gegner):"ki";
  syncSizes();
  if(best&&Array.from($("rank-size").options).some(o=>o.value===String(best.groesse)))$("rank-size").value=String(best.groesse);
  if(g.dart)$("dart-rank-category").value="siege";
  showView("rank");
  // Bring the filters and own place into view, not the previous card's scroll position.
  $("tab-rank").scrollIntoView?.({block:"start"});
}
async function saveConsent(activate){
  if(busy||loading||!member||!privateData)return;
  const id=game().id,alias=$("alias").value.trim();
  if(activate&&(!privateData.freigaben[id]&&!$("consent-check").checked)){consentMessage("Bitte bestätige zuerst die freiwillige Teilnahme.");return;}
  if(activate&&([...alias].length<2||[...alias].length>28)){consentMessage("Bitte gib einen Namen mit 2 bis 28 Zeichen ein.");return;}
  if(!activate&&!confirm("Deine Teilnahme für diese Spielart beenden? Dein Name und deine Platzierungen werden aus deren Ranglisten entfernt. Deine persönlichen Ergebnisse bleiben gespeichert."))return;
  const gen=epoch;busy=true;++request;clearRank();setControls();consentMessage("Wird gespeichert …");
  let saved=false;
  try{
    const {error}=await supabase.rpc("spielstatistik_freigabe",{p_spielart:id,p_aktiv:activate,p_alias:activate?alias:null});
    if(gen!==epoch)return;
    if(error)throw error;
    saved=true;
    // Sichtbare lokale Freigabe direkt korrigieren; dann vom Server neu einlesen.
    if(activate)privateData.freigaben[id]=alias;else delete privateData.freigaben[id];
    renderPrivate();renderConsent();
    consentMessage(activate?"Deine Freigabe wurde gespeichert.":"Deine Teilnahme wurde beendet.");
    const d=await fetchPrivate(false);if(gen!==epoch)return;
    privateData=d;renderPrivate();renderConsent();await loadRank();
  }catch(err){
    if(gen===epoch){
      if(saved){consentMessage("Änderung gespeichert. Bitte aktualisiere, um alle Ergebnisse neu zu laden.");}
      else {consentMessage(err?.code==="22023"?err.message:err?.code==="42501"?"Bitte melde dich erneut an.":"Änderung konnte nicht bestätigt werden. Bitte aktualisiere.");await loadRank();}
    }
  }finally{if(gen===epoch){busy=false;setControls();}}
}
function reset(){
  ++epoch;++request;member=null;privateData=null;busy=false;loading=false;rankCounting=false;rankCounted=false;privateCounted=false;
  $("content").hidden=true;$("reload").hidden=true;$("private-cards").replaceChildren();clearRank();
  $("alias").value="";$("consent-state").textContent="";$("consent-check").checked=false;consentMessage("");
  view="rank";$("tab-private").setAttribute("aria-pressed","false");$("tab-rank").setAttribute("aria-pressed","true");
  $("private-view").hidden=true;$("rank-view").hidden=false;setControls();
}
let authRequest=0;
async function initialize(){
  const ar=++authRequest;status("Anmeldung wird geprüft …");
  try{
    const {data,error}=await supabase.auth.getUser();
    if(ar!==authRequest)return;
    if(error||!data?.user){reset();$("login").hidden=false;status("");return;}
    if(member!==data.user.id){reset();member=data.user.id;}
    $("login").hidden=true;await refresh({count:true});
  }catch(err){if(ar===authRequest){reset();$("login").hidden=false;status("Anmeldung konnte nicht geprüft werden. Bitte lade die Seite erneut.");}}
}
for(const g of games){const o=e("option","",g.title);o.value=g.id;$("rank-game").append(o);}
$("rank-game").value=games[0].id;syncSizes();
$("tab-private").addEventListener("click",()=>showView("private"));
$("tab-rank").addEventListener("click",()=>showView("rank"));
$("reload").addEventListener("click",()=>void refresh({count:true}));
$("rank-game").addEventListener("change",()=>{syncSizes();renderConsent();consentMessage("");void loadRank();});
$("rank-opponents").addEventListener("change",()=>{syncSizes();void loadRank();});
$("rank-size").addEventListener("change",()=>void loadRank());
$("dart-rank-category").addEventListener("change",()=>void loadRank());
$("bob27-rank-category").addEventListener("change",()=>void loadRank());
$("alias-form").addEventListener("submit",event=>{event.preventDefault();void saveConsent(true);});
$("consent-revoke").addEventListener("click",()=>void saveConsent(false));
supabase.auth.onAuthStateChange((event,session)=>{
  if(event==="SIGNED_OUT"){++authRequest;reset();$("login").hidden=false;status("Du bist abgemeldet.");}
  else if(event==="SIGNED_IN"&&session?.user&&session.user.id!==member){++authRequest;reset();$("login").hidden=true;setTimeout(()=>void initialize(),0);}
});
void initialize();
