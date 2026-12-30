// Only aggregate reactions for currently published posts leave the server.
const safeCount=value=>Number.isSafeInteger(value)&&value>=0?value:0;
export function blogStats(data,views={},likes={},inquiries=[]){
  const categories=new Map(data.categories.map(c=>[c.id,c.label]));
  const inquiryCounts=new Map(),seen=new Set();
  // Existing forms save "pathname | campaign". Match only the submitting article,
  // never a blog URL appearing in campaign text, a home form or a contact form.
  // allInquiries() supplies only retained records; no separate lifetime counter.
  for(const record of inquiries){
    if(!record.id||seen.has(record.id))continue;
    seen.add(record.id);
    const source=record.fields?.source;
    if(typeof source!=='string')continue;
    const match=source.split(' | ')[0].trim().match(/^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
    if(match)inquiryCounts.set(match[1],(inquiryCounts.get(match[1])||0)+1);
  }
  const posts=data.posts.map(post=>({
    slug:post.slug,title:post.title,category:post.category,categoryLabel:categories.get(post.category)||post.category,
    datePublished:post.datePublished||'',
    views:safeCount(Object.hasOwn(views,post.slug)?views[post.slug]:0),
    likes:Object.hasOwn(likes,post.slug)&&likes[post.slug]&&typeof likes[post.slug]==='object'?Object.keys(likes[post.slug]).length:0,
    inquiries:inquiryCounts.get(post.slug)||0
  }));
  return {posts,categories:data.categories.map(({id,label})=>({id,label})),updatedAt:new Date().toISOString()};
}
