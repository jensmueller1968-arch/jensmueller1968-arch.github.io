/* Gerstengruss – interaktive Toiletten. Die Datenbank entscheidet über jede Belegung. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const tueren = ["damen", "herren"];
  const namen = {damen:"Damentoilette",herren:"Herrentoilette"};
  // Eigene Sprüche. Für alle Besucher gilt derselbe Berliner Kalendertag.
  const sprueche = [
    "Wer hier länger sitzt als am Stammtisch, hat die falsche Kneipenstrategie.",
    "Kurze Sitzung, lange Freundschaft.",
    "Hier hat jeder Gelegenheit, seinen Sitzplatz selbst zu bestimmen.",
    "Der Wirt serviert Bier, keine Sitzplatzreservierungen.",
    "Ein guter Gast lässt den Platz schöner zurück, als er ihn vorgefunden hat.",
    "Diese Kabine ist der einzige Tisch, an dem wir keine KI einsetzen.",
    "Bitte nicht klopfen. Hier wird gerade nicht getuppt.",
    "Das stille Örtchen ist der einzige Ort, an dem Schweigen erwünscht ist.",
    "Auch der Gerstenbaron muss mal eine Sitzung einberufen.",
    "Das ist keine Teambesprechung. Einer reicht.",
    "Wer bis hierher gekommen ist, hat den Weg schon mal verstanden.",
    "Beim Kegeln bitte alle Neune. Hier bitte alles sauber.",
    "Hier gibt es keine Nachspielzeit.",
    "Du sitzt goldrichtig. Nur die Theke ist woanders.",
    "Die beste Unterhaltung beginnt nach dem Händewaschen.",
    "Ideen kommen einem überall. Besprechungen bitte am Stammtisch.",
    "Das wichtigste Getränk auf diesem Tisch ist die Seife.",
    "Wer hier Skat spielt, hat drei Mitspieler zu viel.",
    "Bei uns hat sogar die Toilette eine Wartezeit. Nur kein Trinkgeld.",
    "Auch ein König braucht manchmal eine Pause.",
    "Hier ist der VIP-Bereich: Very Important Pause.",
    "Bierdeckel gehören auf den Tisch, nicht auf den Spülkasten.",
    "Bitte die gute Laune mitnehmen und den Rest ordentlich hinterlassen.",
    "Alle Türen sind gleich wichtig. Diese hier vielleicht gerade etwas mehr.",
    "Manche brauchen einen Stammtisch, andere erst mal einen Moment für sich.",
    "Handyempfang gut. Sitzungsdisziplin ausbaufähig.",
    "Hier wird nichts gewonnen, außer ein bisschen Zeit für sich.",
    "Die nächsten 30 Sekunden gehören dir. Danach der Kneipe.",
    "Bitte keinen Antrag auf eine Sitzungsverlängerung stellen.",
    "Wir sind eine Kneipe, keine Konferenz mit Kacheln.",
    "Hier dürfen auch schlechte Verlierer kurz durchatmen.",
    "Ein bisschen Ruhe ist auch eine Form von Prost.",
    "Wer keine Punkte beim Tuppen hat, sammelt hier bitte auch keine.",
    "Dieser Raum hat eine eigene Hausregel: sauber rein, sauber raus.",
    "Die besten Strategien entstehen zwischen zwei Runden. Nicht zwischen zwei Fliesen.",
    "Eine Pause ist keine Niederlage. Eine Stunde hier schon eher.",
    "Bitte einmal Hände waschen, bevor du wieder die Karten mischst.",
    "Dass du hier bist, steht in keinem Gästebuch.",
    "Hier ist der Platz für dringende Angelegenheiten.",
    "Der Wirt hat Humor. Die Klobürste auch – benutzt werden möchte sie trotzdem.",
    "Nicht jede Sitzung braucht ein Protokoll.",
    "Wenn du dich hier festsetzt, verpasst du womöglich deine Runde.",
    "Die goldene Regel am Stammtisch gilt auch hier: Rücksicht nehmen.",
    "Kneipensport ist gut. Der Sprint hierher zählt nicht.",
    "Wer Ordnung hält, muss sich nebenan nicht entschuldigen.",
    "Hier gibt es weder Karten noch Würfel. Nur einen sehr guten Grund zu sitzen.",
    "Wer draußen wartet, freut sich über eine schnelle Nachricht: Frei!",
    "Den besten Spruch gibt es morgen. Du musst nicht so lange warten.",
    "Bitte keine Reservierung für nächsten Freitag hinterlassen.",
    "Heute bleiben wir sauber. Morgen auch.",
    "Ein echter Kneipengänger findet die Toilette auch ohne Karte.",
    "Wer beim Kegeln abräumt, darf hier gern ebenfalls aufräumen.",
    "Es gibt für alles einen Ort. Für Geschichten über diesen Ort nicht unbedingt.",
    "Hier wird nicht geschummelt. Das Klopapier zählt niemand.",
    "Keine Sorge, die Statistik verrät nicht, wer hier sitzt.",
    "Die einzige Runde, die hier erwünscht ist, ist die Toilettenpapierrolle.",
    "Das Leben ist zu kurz für schlechte Laune und leere Seifenspender.",
    "Manche Türen öffnen neue Möglichkeiten. Diese hier eher alte Bedürfnisse.",
    "So viel Ruhe gibt es am Stammtisch selten. Genieß sie kurz.",
    "Den nächsten Wurf bitte auf der Kegelbahn.",
    "Eine saubere Kabine ist das schönste Kompliment an den nächsten Gast.",
    "Auch der Spruch des Tages braucht ab und zu eine Pause.",
    "Wer hier Maibock sucht, sollte wieder an die Theke gehen.",
    "Tür zu, Ruhe rein. Tür auf, gute Laune raus."
  ];
  const quoteFor = date => {
    const day = Date.parse(date+"T00:00:00Z");
    if (!Number.isFinite(day)) throw Error("Tagesdatum fehlt.");
    const i = Math.floor(day/86400000);
    return sprueche[((i % sprueche.length)+sprueche.length)%sprueche.length];
  };
  let generation=0, lease=null, kabinen=null, client=null, session=false, busy=false;
  let polling=null, timer=null, pollTimer=null, animationTimer=null;
  // Polling und Aktionen serialisieren, damit eine ältere Antwort nichts überschreibt.
  let queue=Promise.resolve();
  const work=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task;};
  const alive=g=>g===generation && $("toilet").open;
  const note=text=>{$("wc-note").textContent=text||"";};
  function hall(){
    clearTimeout(animationTimer);
    $("wc-inside").hidden=true;$("wc-hall-view").hidden=false;
    for(const tuer of tueren)$("wc-door-"+tuer).classList.remove("reveal");
  }
  function paint(){
    for(const tuer of tueren){
      const status=kabinen?.[tuer],taken=!!status?.besetzt;
      const label=!session?"Anmeldung nötig":!status?"Wird geprüft …":taken?"🔴 Besetzt · "+status.rest+" s":"🟢 Frei · Öffnen";
      $("wc-state-"+tuer).textContent=label;
      const disabled=!session||!status||taken||busy||!!lease;
      $("wc-choice-"+tuer).disabled=disabled;
      $("wc-choice-"+tuer).classList.toggle("occupied",taken);
      $("wc-door-"+tuer).disabled=disabled;
      $("wc-door-"+tuer).setAttribute("aria-label",namen[tuer]+": "+label);
    }
    $("wc-exit").disabled=busy;
  }
  async function rpc(action,tuer=null,token=null){
    if(!client)throw Error("Verbindung zur Kneipe fehlt.");
    const {data,error}=await client.rpc("kneipen_wc",{p_aktion:action,p_tuer:tuer,p_schluessel:token});
    if(error){if(error.code==="42501")throw Error("Bitte melde dich erneut an.");throw Error("Die Kabinenverwaltung ist gerade nicht erreichbar.");}
    if(!data||typeof data.ok!=="boolean"||!data.kabinen||!data.tag)throw Error("Ungültige Antwort der Kabinenverwaltung.");
    return data;
  }
  function setStatus(result){kabinen=result.kabinen;paint();}
  function startPoll(g){
    if(!alive(g))return;
    clearTimeout(pollTimer);
    if(session)pollTimer=setTimeout(()=>void refresh(g),4000);
  }
  async function refresh(g){
    if(!alive(g)||!session)return;
    if(busy||polling){startPoll(g);return;}
    polling=work(async()=>{
      if(!alive(g)||busy)return;
      try{
        const result=await rpc("status",null,lease?.token??null);
        if(!alive(g))return;
        setStatus(result);
        if($("wc-note").textContent.includes("Neuer Versuch folgt."))note("");
        if(lease){
          const own=result.kabinen[lease.tuer];
          if(!own?.mein){lease=null;hall();note("Die Kabine ist wieder frei.");paint();}
          else lease.until=performance.now()+own.rest*1000;
        }
      }catch(e){if(alive(g)){kabinen=null;paint();note(e.message+" Neuer Versuch folgt.");}}
    });
    try{await polling;}finally{polling=null;startPoll(g);}
  }
  function tick(){
    if(!lease)return;
    const s=Math.max(0,Math.ceil((lease.until-performance.now())/1000));
    $("wc-seconds").textContent=String(s);
    if(s===0&&!busy)void leave(true);
  }
  async function enter(tuer){
    if(!session||!kabinen?.[tuer]||kabinen[tuer].besetzt||busy||lease)return;
    const g=generation,token=crypto.randomUUID();
    void window.gerstengrussTon?.play('klopf');
    busy=true;note("");paint();
    try{
      await work(async()=>{
        if(!alive(g))return;
        let result;
        try{result=await rpc("oeffnen",tuer,token);}
        catch(e){
          // Ein Request kann trotz verlorener Antwort den Server erreicht haben.
          try{await rpc("verlassen",tuer,token);}catch{}
          throw e;
        }
        if(!alive(g)){
          if(result.kabinen[tuer]?.mein)try{await rpc("verlassen",tuer,token);}catch{}
          return;
        }
        setStatus(result);
        if(!result.ok||!result.kabinen[tuer]?.mein){note(result.meldung||"Die Tür ist gerade nicht frei.");return;}
        lease={tuer,token,until:performance.now()+result.kabinen[tuer].rest*1000};
        $("wc-quote").textContent=quoteFor(result.tag);
        $("wc-quote-date").textContent=new Date(result.tag+"T12:00:00Z").toLocaleDateString("de-DE",{timeZone:"Europe/Berlin",day:"numeric",month:"long",year:"numeric"});
        $("wc-quote-date").dateTime=result.tag;
        $("wc-inside-title").textContent=namen[tuer];
        $("wc-door-"+tuer).classList.add("reveal");
        const reveal=()=>{
          if(!alive(g)||lease?.token!==token)return;
          $("wc-hall-view").hidden=true;$("wc-inside").hidden=false;$("wc-inside-title").focus();
        };
        if(matchMedia("(prefers-reduced-motion: reduce)").matches)reveal();
        else animationTimer=setTimeout(reveal,640);
        tick();
      });
    }catch(e){if(alive(g))note(e.message);}
    finally{if(alive(g)){busy=false;paint();startPoll(g);}}
  }
  async function leave(expired=false){
    if(!lease||busy)return;
    const old=lease,g=generation;
    if(!expired)void window.gerstengrussTon?.play('spuelung');
    busy=true;lease=null;hall();paint();
    note(expired?"Die 30 Sekunden sind vorbei – die Kabine ist wieder frei.":"Tür wird freigegeben …");
    try{
      const data=await work(()=>rpc("verlassen",old.tuer,old.token));
      if(alive(g)){setStatus(data);if(!expired)note("Danke! Die Kabine ist wieder frei. 😄");}
    }catch(e){if(alive(g)){kabinen=null;note("Verbindung verloren. Die Belegung endet spätestens nach 30 Sekunden.");}}
    finally{if(alive(g)){busy=false;paint();startPoll(g);}}
  }
  async function oeffneFlur(){
    const g=++generation;
    busy=false;session=false;kabinen=null;lease=null;hall();paint();
    $("wc-login").hidden=true;
    note("Einen Moment, die Türen werden geprüft …");
    try{
      // Gäste können den Flur sehen; eine gemeinsame Kabine belegen nur Mitglieder.
      let hasSession=false;
      try{hasSession=Boolean(localStorage.getItem("sb-ipvgikposcbwpbwehpbw-auth-token"));}catch{}
      if(!hasSession){if(alive(g)){note("Bitte melde dich an, um eine Tür zu öffnen.");$("wc-login").hidden=false;}return;}
      const c=await window.gerstengrussKneipenClient?.();
      if(!alive(g))return;
      if(!c)throw Error("Verbindung zur Kneipe fehlt. Bitte versuche es erneut.");
      const {data,error}=await c.auth.getSession();
      if(!alive(g))return;
      if(error||!data?.session){note("Bitte melde dich an, um eine Tür zu öffnen.");$("wc-login").hidden=false;return;}
      client=c;session=true;note("");paint();await refresh(g);
      if(alive(g)){clearInterval(timer);timer=setInterval(tick,250);}
    }catch(e){if(alive(g))note(e.message);}
  }
  function schliesseFlur(){
    ++generation;
    clearTimeout(pollTimer);clearInterval(timer);clearTimeout(animationTimer);
    const old=lease;lease=null;kabinen=null;session=false;busy=false;
    if(old)void work(()=>rpc("verlassen",old.tuer,old.token)).catch(()=>{});
    hall();paint();
  }
  for(const tuer of tueren){
    $("wc-door-"+tuer).onclick=()=>void enter(tuer);
    $("wc-choice-"+tuer).onclick=()=>void enter(tuer);
  }
  $("wc-exit").onclick=()=>void leave();
  window.addEventListener("pagehide",schliesseFlur);
  window.addEventListener("pageshow",e=>{if(e.persisted&&$("toilet").open)void oeffneFlur();});
  window.gerstengrussWC={oeffneFlur,schliesseFlur};
})();
