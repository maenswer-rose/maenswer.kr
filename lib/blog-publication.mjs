import fs from 'node:fs';

const recovery=JSON.parse(fs.readFileSync(new URL('../content/blog-recovery.json',import.meta.url),'utf8'));
const visibility=JSON.parse(fs.readFileSync(new URL('../content/blog-visibility.json',import.meta.url),'utf8'));

// Presentation-only policy: never delete or change the stored post status.
// Archive copies supplement snapshot mode only; they must never replace live CMS edits.
export function publicationData(data,{snapshot=false,hiddenCategories=visibility.hiddenCategories}={}){
  const hidden=new Set(hiddenCategories);
  const posts=new Map(data.posts.map(post=>[post.slug,post]));
  if(snapshot)for(const post of recovery.posts){
    if(!posts.has(post.slug))posts.set(post.slug,structuredClone(post));
  }
  return {...data,categories:data.categories.filter(category=>!hidden.has(category.id)),posts:[...posts.values()].filter(post=>!hidden.has(post.category))};
}
