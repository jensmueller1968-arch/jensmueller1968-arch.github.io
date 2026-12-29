/* Gerstengruss: nur grobe Tagesgesamtzahlen, keine Titel oder Bestellungen.
   Der Aufruf darf niemals die Navigation oder das Spiel blockieren. */
(() => {
  "use strict";
  const URL="https://ipvgikposcbwpbwehpbw.supabase.co";
  const KEY="sb_publishable_9_cje1CsYa1WjgByeiLolQ_tablDBPZ";
  const SESSION="sb-ipvgikposcbwpbwehpbw-auth-token";
  const erlaubt=new Set(["toilette","speisekarte","jukebox","musikwunsch"]);
  const zuletzt=new Map();
  let clientPromise;
  function mitSessionHinweis(){
    try {return Boolean(localStorage.getItem(SESSION));}
    catch {return false;}
  }
  function client(){
    if(!clientPromise){
      clientPromise=import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
        .then(({createClient})=>createClient(URL,KEY,{
          global:{fetch:(input,init)=>{
            const adresse=typeof input==="string"?input:(input?.url||String(input));
            return fetch(input,adresse.includes("/rest/v1/rpc/kneipenaktion_zaehlen")
              ? {...init,keepalive:true}:init);
          }}
        }))
        .catch(()=>{clientPromise=undefined;return null;});
    }
    return clientPromise;
  }
  // Ohne gespeicherte Anmeldesitzung wird keinerlei Zaehleranfrage gesendet.
  // Die tatsaechliche Mitgliedsberechtigung prueft ausschliesslich die DB.
  async function zaehlen(aktion){
    if(!erlaubt.has(aktion)||!mitSessionHinweis())return;
    const jetzt=Date.now();
    // Versehentliche Doppeltipps unterbinden; es sind keine Unique-Visitor-Zaehler.
    if(jetzt-(zuletzt.get(aktion)||0)<1500)return;
    zuletzt.set(aktion,jetzt);
    try {
      const c=await client();
      if(!c)return;
      const {data,error}=await c.auth.getSession();
      if(error||!data?.session?.access_token)return;
      await c.rpc("kneipenaktion_zaehlen",{p_aktion:aktion});
    } catch { /* Statistik ist optional, niemals einen Klick unterbrechen. */ }
  }
  window.gerstengrussStatistik=zaehlen;
  // Dieselbe Sitzung für die Kabinenverwaltung nutzen; keine zweite Auth-Instanz.
  window.gerstengrussKneipenClient=client;
  // Angemeldete Sitzungen frueh vorbereiten, damit die Weiterleitung flott bleibt.
  if(mitSessionHinweis())void client();
})();
