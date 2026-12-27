(() => {
  const counters=[...document.querySelectorAll('[data-blog-view]')];
  if(!counters.length)return;
  const endpoint='/api/views';
  const format=new Intl.NumberFormat('ko-KR');
  const show=counts=>counters.forEach(node=>{
    const value=counts[node.dataset.blogView];
    if(Number.isSafeInteger(value)&&value>=0)node.textContent='조회수 '+format.format(value);
  });
  const get=async()=>{
    const response=await fetch(endpoint,{cache:'no-store',credentials:'same-origin'});
    if(response.ok)show((await response.json()).counts||{});
  };
  async function track(){
    const slug=counters[0].dataset.blogView;
    const mark='maenswer-viewed:'+slug;
    // When storage is blocked we show the total without counting a possibly repeated reload.
    try{
      if(sessionStorage.getItem(mark))return get();
      sessionStorage.setItem(mark,'1');
    }catch{return get();}
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug}),credentials:'same-origin',keepalive:true,cache:'no-store'});
      if(!response.ok)throw Error('count');
      const result=await response.json();
      show({[slug]:result.count});
    }catch{
      try{sessionStorage.removeItem(mark);}catch{}
      await get().catch(()=>{});
    }
  }
  if(document.body.dataset.blogPage==='article'){
    // A hidden/prerendered tab should not count until it actually becomes visible.
    if(document.visibilityState==='visible')track().catch(()=>{});
    else document.addEventListener('visibilitychange',function visible(){
      if(document.visibilityState==='visible'){document.removeEventListener('visibilitychange',visible);track().catch(()=>{});}
    });
  }else get().catch(()=>{});
})();
