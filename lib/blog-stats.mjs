// Only aggregate reactions for currently published posts leave the server.
const safeCount=value=>Number.isSafeInteger(value)&&value>=0?value:0;
export function blogStats(data,views={},likes={}){
  const categories=new Map(data.categories.map(c=>[c.id,c.label]));
  const posts=data.posts.map(post=>({
    slug:post.slug,title:post.title,category:post.category,categoryLabel:categories.get(post.category)||post.category,
    datePublished:post.datePublished||'',
    views:safeCount(Object.hasOwn(views,post.slug)?views[post.slug]:0),
    likes:Object.hasOwn(likes,post.slug)&&likes[post.slug]&&typeof likes[post.slug]==='object'?Object.keys(likes[post.slug]).length:0
  }));
  return {posts,categories:data.categories.map(({id,label})=>({id,label})),updatedAt:new Date().toISOString()};
}
