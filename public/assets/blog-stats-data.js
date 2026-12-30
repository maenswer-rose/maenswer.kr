const formatDate=value=>value?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value)):'';
export function selectStats(posts,{search='',category='all',sort='likes'}={}){
  const needle=search.trim().toLocaleLowerCase('ko-KR');
  const filtered=posts.filter(post=>(category==='all'||post.category===category)&&post.title.toLocaleLowerCase('ko-KR').includes(needle));
  const recent=(a,b)=>String(b.datePublished).localeCompare(String(a.datePublished));
  const title=(a,b)=>a.title.localeCompare(b.title,'ko-KR');
  return filtered.sort((a,b)=>sort==='title'?title(a,b):sort==='recent'?recent(a,b)||title(a,b):sort==='inquiries'?(b.inquiries||0)-(a.inquiries||0)||b.views-a.views||recent(a,b)||title(a,b):sort==='views'?b.views-a.views||b.likes-a.likes||recent(a,b)||title(a,b):b.likes-a.likes||b.views-a.views||recent(a,b)||title(a,b));
}
export function statsTotals(posts){return posts.reduce((total,post)=>({posts:total.posts+1,views:total.views+post.views,likes:total.likes+post.likes,inquiries:total.inquiries+(post.inquiries||0)}),{posts:0,views:0,likes:0,inquiries:0});}
export function statsCsv(posts){
  const cell=value=>{let text=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  const rows=[['글 제목','카테고리','발행일','누적 조회수','좋아요','상담 신청(보관 중)','글 주소'],...posts.map(p=>[p.title,p.categoryLabel,formatDate(p.datePublished),p.views,p.likes,p.inquiries||0,'https://maenswer.kr/blog/'+encodeURIComponent(p.slug)+'/'])];
  return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
