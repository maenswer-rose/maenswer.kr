(() => {
  const buttons=[...document.querySelectorAll('[data-blog-like]')];
  if(!buttons.length)return;
  const format=new Intl.NumberFormat('ko-KR'),states=new Map(),busy=new Set();
  const storageKey='maenswer-like-visitor',syncKey='maenswer-likes-updated';
  const visitorPattern=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  let visitor='',revision=0,loadId=0;
  try{
    visitor=localStorage.getItem(storageKey)||'';
    if(!visitorPattern.test(visitor)){
      visitor=crypto.randomUUID();
      localStorage.setItem(storageKey,visitor);
    }
  }catch{visitor='';}
  const headers=()=>visitor?{'X-Blog-Visitor':visitor}:{};
  const status=document.createElement('p');
  status.className='blog-like-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;
  document.body.append(status);
  let statusTimer;
  function announce(message){
    clearTimeout(statusTimer);status.textContent=message;status.hidden=false;
    statusTimer=setTimeout(()=>{status.hidden=true;},6000);
  }
  function render(slug){
    const state=states.get(slug);
    for(const button of buttons.filter(node=>node.dataset.blogLike===slug)){
      button.disabled=!visitor||busy.has(slug);
      button.setAttribute('aria-busy',String(busy.has(slug)));
      button.setAttribute('aria-pressed',String(Boolean(state?.liked)));
      button.querySelector('[data-like-count]').textContent=state?format.format(state.count):'—';
      button.setAttribute('aria-label',`${button.dataset.likeTitle} · ${state?.liked?'좋아요 취소':'좋아요'}${state?' · '+format.format(state.count)+'개':''}`);
      button.title=!visitor?'좋아요를 누르려면 브라우저의 저장 기능을 허용해 주세요.':state?.liked?'다시 누르면 좋아요가 취소됩니다.':'좋아요';
    }
  }
  async function load(){
    const id=++loadId,startedAt=revision;
    const response=await fetch('/api/likes',{headers:headers(),credentials:'same-origin',cache:'no-store'});
    if(!response.ok)throw Error('load');
    const result=await response.json();
    if(id!==loadId||startedAt!==revision)return;
    for(const slug of new Set(buttons.map(button=>button.dataset.blogLike))){
      const state=result.posts?.[slug];
      if(busy.has(slug)||!Number.isSafeInteger(state?.count)||state.count<0)continue;
      states.set(slug,state);render(slug);
    }
  }
  async function toggle(slug){
    if(!visitor||busy.has(slug))return;
    if(!states.has(slug)){
      try{await load();announce('좋아요 정보를 불러왔습니다. 다시 눌러 주세요.');}
      catch{announce('좋아요를 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.');}
      return;
    }
    revision++;busy.add(slug);render(slug);
    try{
      const response=await fetch('/api/likes',{method:'POST',headers:{...headers(),'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({slug,liked:!states.get(slug).liked})});
      const result=await response.json();
      if(!response.ok||!Number.isSafeInteger(result.count)||result.count<0||typeof result.liked!=='boolean')throw Error(result.error||'좋아요를 저장하지 못했습니다. 잠시 후 다시 눌러 주세요.');
      states.set(slug,result);
      announce(result.liked?'좋아요를 눌렀습니다.':'좋아요를 취소했습니다.');
      try{localStorage.setItem(syncKey,JSON.stringify({slug,at:Date.now()}));}catch{}
    }catch(error){
      states.delete(slug);
      announce(error.message==='Failed to fetch'?'연결을 확인한 뒤 다시 눌러 주세요.':error.message);
    }finally{
      revision++;busy.delete(slug);render(slug);
      if(!states.has(slug))load().catch(()=>{});
    }
  }
  for(const button of buttons){
    button.addEventListener('click',()=>toggle(button.dataset.blogLike));
  }
  load().catch(()=>{
    for(const slug of new Set(buttons.map(button=>button.dataset.blogLike)))render(slug);
    announce('좋아요를 불러오지 못했습니다. 버튼을 누르면 다시 시도합니다.');
  });
  window.addEventListener('focus',()=>load().catch(()=>{}));
  window.addEventListener('storage',event=>{
    if(event.key===storageKey){visitor=visitorPattern.test(event.newValue||'')?event.newValue:'';states.clear();}
    if([storageKey,syncKey].includes(event.key))load().catch(()=>{});
  });
})();
