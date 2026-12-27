(() => {
const menus=[{"label":"맨써소개","items":[["맨써컴퍼니 소개","/#about","공간과 배움, 사업을 잇는 맨써"],["대표 인사말","/#greeting","이해원 대표의 이야기"],["운영 브랜드","/#brands","맨써가 연결하는 네 가지 사업"],["오시는 길","/#visit","제주시 신대로 145"]]},{"label":"사업분야","items":[["비상주오피스","/#space-services","공간과 이용 상담","비상주오피스"],["공유오피스","/#space-services","나에게 맞는 업무 공간","공유오피스"],["미팅룸·공간대관","/#space-services","회의와 교육을 위한 공간","미팅룸·공간대관"],["플라워몰","/#flowers","온라인 꽃 주문·전국 꽃배달","플라워몰"]]},{"label":"대표스토리","items":[["이해원 대표 이야기","/#story","사람과 사업을 연결하는 경험"],["300만원의 시작","/#beginning","꽃집에서 시작한 창업 이야기"],["저서 소개","/#book","현장의 경험을 담은 책"]]},{"label":"교육·콘텐츠","items":[["AI마케팅 교육","/#education","내 사업에 맞는 콘텐츠와 실행","AI마케팅 교육"],["창업·브랜딩 코칭","/#coaching","방향과 차별점을 함께 정리하기","창업·브랜딩 코칭"],["교육·협업 문의","/contact/?inquiry=%EA%B5%90%EC%9C%A1%C2%B7%ED%98%91%EC%97%85%20%EC%A0%9C%EC%95%88#contact-form","강의와 협업 제안","교육·협업 제안"]]},{"label":"블로그","items":[["전체 글","/blog/#blog-posts","카테고리와 검색으로 찾아보기"],["공간·오피스","/blog/?category=space#blog-posts","제주에서 일하고 만나는 공간",null,null,[["비상주오피스","/blog/?category=space&topic=virtual#blog-posts",""],["공유오피스·자유석","/blog/?category=space&topic=coworking#blog-posts",""],["미팅룸·공간대관","/blog/?category=space&topic=rental#blog-posts",""],["제주 워케이션","/blog/?category=space&topic=workation#blog-posts",""]]],["AI마케팅·콘텐츠","/blog/?category=ai#blog-posts","작은 사업의 마케팅 실행",null,null,[["AI마케팅 입문","/blog/?category=ai&topic=ai-start#blog-posts",""],["블로그·영상 콘텐츠","/blog/?category=ai&topic=content#blog-posts",""]]],["창업·브랜딩","/blog/?category=startup#blog-posts","내 사업의 방향과 차별점",null,null,[["브랜드 설계","/blog/?category=startup&topic=brand#blog-posts",""]]],["사업가의 태도","/blog/?category=mindset#blog-posts","실행·꾸준함·재도전을 위한 생각과 습관",null,null,[["실행·습관·회복","/blog/?category=mindset&topic=attitude#blog-posts",""]]],["대표스토리","/blog/?category=story#blog-posts","현장에서 쌓은 창업의 기록",null,null,[["이해원의 창업 이야기","/blog/?category=story&topic=founder#blog-posts",""]]],["플라워 비즈니스","/blog/?category=flower#blog-posts","꽃과 고객을 연결하는 정보",null,null,[["꽃 주문·선물 안내","/blog/?category=flower&topic=flower-order#blog-posts",""]]]]},{"label":"소식·안내","items":[["공지사항","/news/notices/","운영시간·휴무·서비스 변경"],["자주 묻는 질문","/news/faq/","예약·주차·우편물·공간 이용"],["교육·행사 안내","/news/events/","강의·특강·행사 모집 및 마감"]]}];
    const header = document.getElementById('site-header');
    const nav = document.getElementById('main-nav');
    const mobileToggle = document.getElementById('mobile-toggle');
    const desktop = window.matchMedia('(min-width:981px)');
    const chevron = '<svg class="chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const renderLink=(item,kind='')=>`<a href="${escape(item[1])}"${kind?` class="${kind}" data-blog-menu-link`:''}${item[3]?` data-inquiry="${escape(item[3])}"`:''}${item[4]?` data-blog-filter="${escape(item[4])}"`:''}>${escape(item[0])}${item[2]&&!kind?`<small>${escape(item[2])}</small>`:''}</a>`;
    function menuItems(menu){
      if(menu.label!=='블로그')return menu.items.map(item=>renderLink(item)).join('');
      const [all,...categories]=menu.items;
      return renderLink(all,'blog-menu-all')+`<div class="blog-menu-groups">${categories.map(item=>`<div class="blog-menu-group">${renderLink(item,'blog-menu-category')}<div class="blog-menu-topics">${(item[5]||[]).map(topic=>renderLink(topic,'blog-menu-topic')).join('')}</div></div>`).join('')}</div>`;
    }
    nav.innerHTML = menus.map((menu,i)=>`<div class="nav-item"><button class="nav-trigger" type="button" aria-expanded="false" aria-controls="submenu-${i}">${escape(menu.label)}${chevron}</button><div class="dropdown${menu.label==='블로그'?' blog-dropdown':''}" id="submenu-${i}" hidden><p class="dropdown-heading">${escape(menu.label)}</p>${menuItems(menu)}</div></div>`).join('')+'<div class="nav-actions"><a class="nav-contact" href="/contact/">상담 문의</a></div>';
    const groups = [...nav.querySelectorAll('.nav-item')];
    function closeGroup(group) { group.querySelector('.nav-trigger').setAttribute('aria-expanded','false'); group.querySelector('.dropdown').hidden=true; }
    function closeAll() { groups.forEach(closeGroup); }
    function openGroup(group) { groups.forEach(other=>{if(other!==group)closeGroup(other);}); group.querySelector('.nav-trigger').setAttribute('aria-expanded','true'); group.querySelector('.dropdown').hidden=false; }
    function closeMobile(returnFocus=false) { header.dataset.mobileOpen='false'; mobileToggle.setAttribute('aria-expanded','false'); mobileToggle.setAttribute('aria-label','전체 메뉴 열기'); document.body.classList.remove('mobile-menu-open'); closeAll(); if(returnFocus)mobileToggle.focus(); }
    groups.forEach(group=>{
      const trigger=group.querySelector('.nav-trigger');
      group.addEventListener('pointerenter',event=>{if(desktop.matches&&event.pointerType==='mouse')openGroup(group);});
      group.addEventListener('pointerleave',event=>{
        if(desktop.matches&&event.pointerType==='mouse')setTimeout(()=>{
          if(!group.matches(':hover')&&!group.contains(document.activeElement))closeGroup(group);
        },180);
      });
      group.addEventListener('focusin',()=>{if(desktop.matches)openGroup(group);});
      group.addEventListener('focusout',event=>{
        // Do not hide a dropdown between pointer down, focus transfer and link click.
        if(desktop.matches&&event.relatedTarget&&!group.contains(event.relatedTarget))setTimeout(()=>{
          if(!group.matches(':hover')&&!group.contains(document.activeElement))closeGroup(group);
        },180);
      });
      trigger.addEventListener('click',event=>{
        if(desktop.matches&&event.detail>0){openGroup(group);return;}
        if(trigger.getAttribute('aria-expanded')==='true')closeGroup(group);else openGroup(group);
      });
      trigger.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();openGroup(group);group.querySelector('.dropdown a').focus();}});
    });
    mobileToggle.addEventListener('click',()=>{const open=header.dataset.mobileOpen==='true';if(open){closeMobile();}else{header.dataset.mobileOpen='true';mobileToggle.setAttribute('aria-expanded','true');mobileToggle.setAttribute('aria-label','전체 메뉴 닫기');document.body.classList.add('mobile-menu-open');}});
    document.addEventListener('pointerdown',event=>{if(!header.contains(event.target)){closeAll();if(!desktop.matches)closeMobile();}});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;const active=groups.find(g=>g.querySelector('.nav-trigger').getAttribute('aria-expanded')==='true');if(active){closeAll();active.querySelector('.nav-trigger').focus();closeAll();}else if(header.dataset.mobileOpen==='true'){closeMobile(true);}});
    desktop.addEventListener('change',()=>closeMobile());

nav.addEventListener('click',event=>{
  const link=event.target.closest('a');if(!link)return;
  if(link.hasAttribute('data-blog-menu-link')&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
    // Resolve the actual destination before hiding the focused menu (notably on touch browsers).
    const target=new URL(link.href,location.href);
    event.preventDefault();
    if(!desktop.matches)closeMobile();else closeAll();
    if(target.href===location.href){
      document.getElementById('blog-posts')?.scrollIntoView({block:'start',behavior:'auto'});
    }else location.assign(target.href);
    return;
  }
  closeAll();if(!desktop.matches)closeMobile();
});
const inquiry=document.getElementById('inquiry-type');
if(inquiry){const value=new URLSearchParams(location.search).get('inquiry');if(value&&[...inquiry.options].some(option=>option.value===value)){inquiry.value=value;inquiry.dispatchEvent(new Event('change',{bubbles:true}));}}
document.addEventListener('click',event=>{const link=event.target.closest('[data-inquiry]');if(link&&inquiry){inquiry.value=link.dataset.inquiry;inquiry.dispatchEvent(new Event('change',{bubbles:true}));}});
const currentPath=location.pathname.replace(/\/$/,'');
const activeLabel=currentPath.startsWith('/blog')?'블로그':currentPath.startsWith('/news/')?'소식·안내':null;
const activeIndex=menus.findIndex(menu=>menu.label===activeLabel);
if(activeIndex>=0){const group=groups[activeIndex];group.querySelector('.nav-trigger').classList.add('is-active');for(const link of group.querySelectorAll('.dropdown a')){const target=new URL(link.href);const here=new URL(location.href);const active=activeLabel==='블로그'?target.pathname.replace(/\/$/,'')===currentPath&&(target.searchParams.get('category')||'all')===(here.searchParams.get('category')||'all')&&(target.searchParams.get('topic')||'')===(here.searchParams.get('topic')||''):target.pathname.replace(/\/$/,'')===currentPath&&target.search===location.search;if(active)link.setAttribute('aria-current','page');}}
})();
