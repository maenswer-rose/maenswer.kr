import {blogSnapshotMode} from '../lib/blog-mode.mjs';
import {createHash} from 'node:crypto';
import {CmsError,readJson,writeJson,consumeLimit} from '../lib/cms-store.mjs';
import {loadState,publicData,slugPattern} from '../lib/cms-model.mjs';
import {bodyJson,json,fail} from '../lib/cms-http.mjs';
import {siteOrigin} from '../lib/site-config.mjs';

const key='cms/blog-likes.json';
const visitorPattern=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const voterId=(slug,visitor)=>createHash('sha256').update(slug+':'+visitor).digest('hex');
const summary=(voters,id)=>({count:Object.keys(voters).length,liked:Boolean(id&&Object.hasOwn(voters,id))});
function allowedOrigin(req){
  const origin=String(req.headers.origin||'');
  return [siteOrigin,'https://www.maenswer.kr'].includes(origin)||Boolean(process.env.CMS_LOCAL_DIR&&!process.env.VERCEL&&process.env.NODE_ENV!=='production'&&origin===process.env.CMS_ORIGIN);
}
async function setLike(slug,visitor,liked){
  const id=voterId(slug,visitor);
  for(let attempt=0;attempt<8;attempt++){
    const state=await readJson(key),posts={...(state.value?.posts||{})};
    const voters={...(Object.hasOwn(posts,slug)?posts[slug]:{})};
    if(Object.hasOwn(voters,id)===liked)return summary(voters,id);
    if(liked)voters[id]=true;else delete voters[id];
    if(Object.keys(voters).length)posts[slug]=voters;else delete posts[slug];
    try{
      // Per-article anonymous hashes only; no names, IP addresses or raw visitor IDs.
      await writeJson(key,{schema:1,posts},state.version);
      return summary(voters,id);
    }catch(error){
      if(error.status!==409||attempt===7)throw error;
      await new Promise(resolve=>setTimeout(resolve,25*(attempt+1)));
    }
  }
}
export default async function handler(req,res){
  if(blogSnapshotMode)return json(res,{paused:true,error:'블로그 반응 집계를 잠시 쉬고 있습니다.'},503);
  try{
    if(!['GET','POST'].includes(req.method))return json(res,{error:'지원하지 않는 요청입니다.'},405);
    if(req.method==='POST'&&(!allowedOrigin(req)||!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json')))
      return json(res,{error:'같은 홈페이지에서 요청해 주세요.'},403);
    const visitor=String(req.headers['x-blog-visitor']||'');
    if(visitor&&!visitorPattern.test(visitor))throw new CmsError('좋아요 정보를 다시 불러와 주세요.');
    if(req.method==='POST'&&!visitor)throw new CmsError('브라우저의 저장 기능을 허용해 주세요.');
    const current=await loadState(),published=new Set(publicData(current.value).posts.map(post=>post.slug));
    if(req.method==='GET'){
      const state=await readJson(key),posts=state.value?.posts||{};
      return json(res,{posts:Object.fromEntries([...published].map(slug=>[slug,summary(Object.hasOwn(posts,slug)?posts[slug]:{},visitor?voterId(slug,visitor):null)]))});
    }
    const body=await bodyJson(req,256);
    if(!body||typeof body!=='object'||typeof body.liked!=='boolean')throw new CmsError('좋아요 요청을 확인해 주세요.');
    const {slug,liked}=body;
    if(typeof slug!=='string'||slug.length>100||!slugPattern.test(slug)||!published.has(slug))throw new CmsError('발행된 글을 찾지 못했습니다.',404);
    await consumeLimit('blog-like:'+voterId('limit',visitor),60,60_000);
    return json(res,{slug,...await setLike(slug,visitor,liked)});
  }catch(error){return fail(res,error);}
}
