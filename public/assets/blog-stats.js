import {selectStats,statsTotals,statsCsv} from './blog-stats-data.js';
const $=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=new Intl.NumberFormat('ko-KR'),day=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium'}),stamp=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
let data=null,csrf='',page=1,busy=false,sessionGeneration=0;
const pageSize=20;
function notice(message,type=''){const node=$('stats-notice');node.textContent=message;node.className='notice '+type;}
function showLogin(setup=false){
  sessionGeneration++;data=null;csrf='';$('stats-retry').hidden=true;$('stats-workspace').hidden=true;$('stats-login').hidden=false;$('stats-logout').hidden=true;$('stats-rows').replaceChildren();
  for(const id of ['stats-total-posts','stats-total-views','stats-total-likes','stats-total-inquiries'])$(id).textContent='—';
  $('stats-login-submit').disabled=setup;$('stats-login-help').textContent=setup?'먼저 글 관리에서 관리자 초기 설정을 완료해 주세요.':'글 관리와 같은 관리자 비밀번호를 사용합니다.';
}
async function api(action,body){
  const response=await fetch('/api/cms?action='+action,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json','X-CMS-CSRF':csrf}:undefined,body:body?JSON.stringify(body):undefined});
  const result=await response.json();
  if(!response.ok){if(response.status===401)showLogin();throw Error(result.error||'통계를 불러오지 못했습니다.');}
  return result;
}
function selected(){return selectStats(data?.posts||[],{search:$('stats-search').value,category:$('stats-category').value,sort:$('stats-sort').value});}
function render(){
  if(!data)return;
  const rows=selected(),totals=statsTotals(rows),pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages);
  for(const field of ['posts','views','likes','inquiries'])$('stats-total-'+field).textContent=number.format(totals[field])+(field==='posts'?'편':'');
  $('stats-rows').innerHTML=rows.slice((page-1)*pageSize,page*pageSize).map(post=>`<tr><th scope="row"><a href="/blog/${encodeURIComponent(post.slug)}/" target="_blank" rel="noopener">${esc(post.title)}<span class="sr-only"> · 새 창</span></a></th><td>${esc(post.categoryLabel)}</td><td><time datetime="${esc(post.datePublished)}">${post.datePublished?esc(day.format(new Date(post.datePublished))):'—'}</time></td><td class="stats-number">${number.format(post.views)}</td><td class="stats-number stats-heart">${number.format(post.likes)}</td><td class="stats-number">${number.format(post.inquiries||0)}</td><td><a href="/admin/?post=${encodeURIComponent(post.slug)}">글 수정</a></td></tr>`).join('')||'<tr><td colspan="7" class="stats-empty">조건에 맞는 발행 글이 없습니다.</td></tr>';
  $('stats-range').textContent=rows.length?`${(page-1)*pageSize+1}–${Math.min(page*pageSize,rows.length)} / ${number.format(rows.length)}편`:'0편';
  $('stats-page').textContent=`${page} / ${pages}`;$('stats-prev').disabled=page<=1;$('stats-next').disabled=page>=pages;$('stats-export').disabled=!rows.length||busy;
  for(const field of ['views','likes','inquiries'])$('stats-'+field+'-heading').setAttribute('aria-sort',$('stats-sort').value===field?'descending':'none');
  $('stats-updated').textContent='마지막 확인: '+stamp.format(new Date(data.updatedAt))+' · 한국 시간';
}
async function load(){
  if(busy)return;busy=true;$('stats-retry').hidden=true;const generation=sessionGeneration;$('stats-reload').disabled=true;$('stats-export').disabled=true;
  try{
    const next=await api('stats');if(generation!==sessionGeneration)return;data=next;
    const chosen=$('stats-category').value;
    $('stats-category').innerHTML='<option value="all">모든 카테고리</option>'+data.categories.map(c=>`<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('');
    $('stats-category').value=data.categories.some(c=>c.id===chosen)?chosen:'all';
    $('stats-login').hidden=true;$('stats-workspace').hidden=false;$('stats-logout').hidden=false;render();notice('발행된 글의 조회수·좋아요와 보관 중인 상담 신청 건수입니다.','success');
  }catch(error){$('stats-retry').hidden=!$('stats-login').hidden;notice(error.message,'error');}
  finally{busy=false;$('stats-reload').disabled=false;if(data)render();}
}
$('stats-login-form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;$('stats-login-submit').disabled=true;
  try{const result=await api('login',{password:$('stats-password').value});csrf=result.csrf;$('stats-password').value='';await load();}
  catch(error){notice(error.message,'error');}finally{$('stats-login-submit').disabled=false;}
});
$('stats-logout').addEventListener('click',async()=>{if(busy)return;try{await api('logout',{});showLogin();notice('로그아웃했습니다.');}catch(error){notice(error.message,'error');}});
$('stats-reload').addEventListener('click',load);
$('stats-retry').addEventListener('click',load);
for(const id of ['stats-search','stats-category','stats-sort'])$(id).addEventListener(id==='stats-search'?'input':'change',()=>{page=1;render();});
$('stats-prev').addEventListener('click',()=>{page=Math.max(1,page-1);render();});$('stats-next').addEventListener('click',()=>{page++;render();});
$('stats-export').addEventListener('click',()=>{
  if(!data||busy)return;const url=URL.createObjectURL(new Blob([statsCsv(selected())],{type:'text/csv;charset=utf-8;'}));
  const link=document.createElement('a');link.href=url;link.download='맨써_블로그_반응통계_'+new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date())+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
(async()=>{try{const session=await api('status');if(session.authenticated){csrf=session.csrf;await load();}else{showLogin(session.setupRequired);notice('관리자 비밀번호로 로그인해 주세요.');}}catch(error){showLogin();notice(error.message,'error');}})();
