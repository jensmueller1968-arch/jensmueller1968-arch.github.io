import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
const supabase=createClient("https://ipvgikposcbwpbwehpbw.supabase.co","sb_publishable_9_cje1CsYa1WjgByeiLolQ_tablDBPZ");
const $=id=>document.getElementById(id);
let operator=false,editing=null,member=null,generation=0,busy=false,counted=false,initializing=false;
const types={neuigkeit:"Neuigkeit",termin:"Termin",wichtig:"Wichtig"};
const dayFormat=new Intl.DateTimeFormat("de-DE",{dateStyle:"medium",timeZone:"Europe/Berlin"});
function day(value){const d=new Date(value?.length===10?value+"T12:00:00Z":value);return Number.isFinite(d.getTime())?dayFormat.format(d):"";}
function e(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
const msg=t=>$("status").textContent=t;
function action(label,fn){const b=e("button","",label);b.type="button";b.onclick=fn;b.disabled=busy;return b;}
function setBusy(on){busy=on;$("reload").disabled=on;for(const b of document.querySelectorAll("#admin button,#notices button,#archive-list button"))b.disabled=on;}
function dateField(){const yes=$("post-kind").value==="termin";$("date-field").hidden=!yes;$("post-date").required=yes;}
function resetForm(){
  editing=null;$("post-form").reset();dateField();$("editor-title").textContent="✍️ Neuen Aushang schreiben";
  $("post-save").textContent="Veröffentlichen";$("post-cancel").hidden=true;
}
function edit(p){
  if(!operator||busy)return;editing=p.id;$("post-title").value=p.titel;$("post-kind").value=p.art;
  $("post-date").value=p.termin||"";$("post-text").value=p.textinhalt;$("post-pin").checked=p.angepinnt;
  dateField();$("editor").open=true;$("editor-title").textContent="✍️ Aushang bearbeiten";
  $("post-save").textContent="Änderungen speichern";$("post-cancel").hidden=false;$("post-title").focus();
}
function card(p,archived=false){
  const n=e("article","notice "+(p.art==="wichtig"?"wichtig ":"")+(p.angepinnt?"pin":""));
  const meta=e("div","meta");meta.append(e("span","tag",types[p.art]||"Aushang"));
  if(p.angepinnt)meta.append(e("span","","📌 Angeheftet"));
  n.append(meta,e("h3","",p.titel));
  if(p.termin)n.append(e("p","event","📅 "+day(p.termin)));
  n.append(e("p","copy",p.textinhalt),e("p","date","Ausgehängt: "+day(p.erstellt_am)));
  if(operator){
    const row=e("div","actions");
    if(archived)row.append(action("Wieder aushängen",()=>void mutate({p_aktion:"wiederherstellen",p_id:p.id})));
    else{
      row.append(action("Bearbeiten",()=>edit(p)));
      row.append(action("Archivieren",()=>{if(confirm("Diesen Aushang vom Brett nehmen?"))void mutate({p_aktion:"archivieren",p_id:p.id});}));
    }
    n.append(row);
  }
  return n;
}
function clear(){
  operator=false;editing=null;$("admin").hidden=true;$("archive").hidden=true;$("board").hidden=true;
  $("reload").hidden=true;$("notices").replaceChildren();$("archive-list").replaceChildren();
  resetForm();$("editor").open=false;
}
function render(data){
  if(!data||typeof data.betreiber!=="boolean"||!Array.isArray(data.aushang)||!Array.isArray(data.archiv))throw Error("Ungültige Antwort vom Schwarzen Brett.");
  operator=data.betreiber;
  $("login").hidden=true;$("admin").hidden=!operator;$("archive").hidden=!operator;$("board").hidden=false;$("reload").hidden=false;
  $("notices").replaceChildren(...data.aushang.map(p=>card(p)));
  if(!data.aushang.length)$("notices").append(e("p","empty","Das Brett ist noch leer. Schau später wieder vorbei!"));
  $("archive-list").replaceChildren(...(operator?data.archiv.map(p=>card(p,true)):[]));
  if(operator&&!data.archiv.length)$("archive-list").append(e("p","","Noch keine archivierten Aushänge."));
  $("archive-title").textContent="Archiv (nur Betreiber) · "+(operator?data.archiv.length:0);
}
async function load({initial=false,quiet=false}={}){
  const gen=generation;
  if(!member||busy)return;
  setBusy(true);if(!quiet)msg("Aushänge werden geladen …");
  try{
    const shouldCount=initial&&!counted;
    const {data,error}=await supabase.rpc("schwarzesbrett_laden",{p_aufruf:shouldCount});
    if(gen!==generation)return;
    if(error)throw error;
    if(shouldCount)counted=true;
    render(data);msg("");
  }catch(err){
    if(gen===generation){msg(err?.code==="42501"?"Bitte melde dich erneut an.":"Das Schwarze Brett konnte nicht geladen werden. Bitte aktualisieren.");$("reload").hidden=false;}
  }finally{if(gen===generation)setBusy(false);}
}
async function mutate(params){
  if(!operator||busy||!member)return;
  const gen=generation;let saved=false;setBusy(true);msg("Wird gespeichert …");
  try{
    const {error}=await supabase.rpc("schwarzesbrett_pflegen",params);
    if(gen!==generation)return;
    if(error)throw error;
    saved=true;
    if(["neu","bearbeiten"].includes(params.p_aktion)||params.p_id===editing){resetForm();$("editor").open=false;}
  }catch(err){if(gen===generation)msg(err?.message||"Speichern fehlgeschlagen.");}
  finally{if(gen===generation)setBusy(false);}
  if(saved&&gen===generation){await load({quiet:true});if(gen===generation&&!$("status").textContent)msg("Aushang gespeichert.");}
}
async function init(){
  if(initializing)return;
  initializing=true;
  const gen=++generation;member=null;counted=false;busy=false;clear();setBusy(false);msg("Anmeldung wird geprüft …");
  try{
    const {data,error}=await supabase.auth.getUser();if(gen!==generation)return;
    if(error||!data?.user){$("login").hidden=false;msg("");return;}
    member=data.user.id;await load({initial:true});
  }catch{if(gen===generation){$("login").hidden=false;msg("Anmeldung nicht erreichbar.");}}
  finally{initializing=false;}
}
$("post-kind").onchange=dateField;
$("post-cancel").onclick=()=>{resetForm();$("editor").open=false;};
$("post-form").onsubmit=event=>{
  event.preventDefault();if(!operator||busy)return;
  const title=$("post-title").value.trim(),text=$("post-text").value.trim(),kind=$("post-kind").value,date=$("post-date").value;
  if(!title||!text||!types[kind]||(kind==="termin"&&!date)){msg("Bitte fülle Titel, Nachricht und gegebenenfalls Datum aus.");return;}
  void mutate({p_aktion:editing===null?"neu":"bearbeiten",p_id:editing,p_titel:title,p_textinhalt:text,p_art:kind,p_termin:kind==="termin"?date:null,p_angepinnt:$("post-pin").checked});
};
$("reload").onclick=()=>void load({initial:!counted});
supabase.auth.onAuthStateChange((event,session)=>{
  if(event==="SIGNED_OUT"){++generation;member=null;busy=false;clear();setBusy(false);$("login").hidden=false;msg("Bitte melde dich erneut an.");}
  else if(event==="SIGNED_IN"&&session?.user&&member!==session.user.id)setTimeout(init,0);
});
void init();
