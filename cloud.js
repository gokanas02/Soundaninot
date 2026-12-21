/* SoundAniNot cloud sync — Supabase Auth + RLS protected project backup */
(function(){
  const SUPABASE_URL = "https://tzajkmynnieorgdjrtol.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_04u2B7jzqxE7sqQdIrvvvw_-_gEU-qW";
  let client = null, user = null, timer = null, syncing = false;
  const $ = id => document.getElementById(id);
  function status(message, ok){
    const el=$("sanCloudStatus"); if(!el)return;
    el.textContent=message; el.style.color=ok===false?"#ff9b9b":"#9fe3c1";
    const banner=document.getElementById("sanModeBanner");
    if(banner)banner.textContent=message;
  }
  function getClient(){
    if(client)return client;
    if(!window.supabase?.createClient)throw new Error("Supabase istemcisi yüklenemedi.");
    client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{flowType:"implicit",detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
    return client;
  }
  async function refresh(){
    if(!client)return;
    const {data:{session}}=await client.auth.getSession();
    user=session?.user||null;
    const email=$("sanCloudEmail"); if(email&&user)email.value=user.email||"";
    $("sanCloudSignIn")?.classList.toggle("hidden",!!user);
    $("sanCloudSignOut")?.classList.toggle("hidden",!user);
    status(user?"Bulut hesabı bağlı: "+(user.email||""):"Yerel kayıt etkin; bulut hesabına giriş yapılmadı.",!!user);
    if(user)await pullAndMerge();
  }
  async function pullAndMerge(){
    if(!user||syncing)return;
    syncing=true;
    try{
      const {data,error}=await getClient().from("san_projects").select("client_project_id,payload,updated_at").eq("owner_id",user.id);
      if(error)throw error;
      const remote=(data||[]).map(row=>row.payload).filter(p=>p&&typeof p==="object");
      const map=new Map(remote.map(p=>[String(p.id),p]));
      for(const local of projects){
        const cloud=map.get(String(local.id));
        if(!cloud || String(local.updatedAt||"")>=String(cloud.updatedAt||""))map.set(String(local.id),local);
      }
      const merged=[...map.values()];
      if(merged.length && typeof persistProjects==="function")persistProjects(merged);
      status("Bulut eşitlemesi tamamlandı. "+merged.length+" proje senkronize edildi.",true);
    }catch(e){console.error("SAN cloud pull:",e);status("Bulut okuma hatası: "+(e.message||e),false)}
    finally{syncing=false}
    if(user)await pushAll();
  }
  async function pushAll(){
    if(!user||syncing)return;
    syncing=true;
    try{
      const rows=projects.map(p=>({owner_id:user.id,client_project_id:String(p.id),payload:p,updated_at:p.updatedAt||new Date().toISOString()}));
      if(rows.length){
        const {error}=await getClient().from("san_projects").upsert(rows,{onConflict:"owner_id,client_project_id"});
        if(error)throw error;
      }
      status(rows.length?"Buluta kaydedildi · "+rows.length+" proje":"Bulut hesabı bağlı · Bu cihazda eşitlenecek proje yok. Önce bir proje oluştur.",true);
    }catch(e){console.error("SAN cloud push:",e);status("Buluta kayıt başarısız: "+(e.message||e),false)}
    finally{syncing=false}
  }
  function scheduleSync(){
    if(!user)return;
    clearTimeout(timer);
    timer=setTimeout(()=>pushAll(),1200);
  }
  async function sendLink(){
    const email=($("sanCloudEmail")?.value||"").trim();
    if(!email){status("Önce e-posta adresini yaz.",false);return}
    try{
      const {error}=await getClient().auth.signInWithOtp({email,options:{emailRedirectTo:location.origin}});
      if(error)throw error;
      status("Giriş bağlantısı gönderildi. E-postadaki bağlantıyı açınca oturum bu tarayıcıda doğrulanır.",true);
    }catch(e){const message=String(e.message||e);if(/rate limit|email rate limit exceeded/i.test(message)){status("Supabase e-posta gönderim limiti dolu. Tekrar denemeden önce limit süresinin yenilenmesini bekle; arka arkaya istek gönderme.",false)}else{status("Giriş bağlantısı gönderilemedi: "+message,false)}}
  }
  async function signOut(){
    try{const {error}=await getClient().auth.signOut();if(error)throw error;user=null;await refresh()}
    catch(e){status("Çıkış yapılamadı: "+(e.message||e),false)}
  }
  async function init(){
    try{
      getClient();
      client.auth.onAuthStateChange((_event,session)=>{
        user=session?.user||null;
        setTimeout(()=>refresh().catch(e=>status(e.message,false)),0);
      });
      await refresh();
    }catch(e){status("Supabase başlatılamadı: "+(e.message||e),false)}
  }
  window.SANCloud={init,scheduleSync,sendLink,signOut,manualSync:()=>pullAndMerge()};
})();