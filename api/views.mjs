import {blogSnapshotMode} from '../lib/blog-mode.mjs';
import {CmsError,readJson,writeJson} from '../lib/cms-store.mjs';
import {loadState,publicData,slugPattern} from '../lib/cms-model.mjs';
import {bodyJson,json,fail} from '../lib/cms-http.mjs';
import {siteOrigin} from '../lib/site-config.mjs';

const key='cms/blog-view-counts.json';
const safeCount=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const allowedOrigin=req=>{
  const origin=String(req.headers.origin||'');
  if([siteOrigin,'https://www.maenswer.kr'].includes(origin))return true;
  return Boolean(process.env.CMS_LOCAL_DIR&&!process.env.VERCEL&&process.env.NODE_ENV!=='production'&&origin===process.env.CMS_ORIGIN);
};
async function increment(slug){
  // Aggregate totals only. No client identifiers, IP addresses or raw access logs are stored here.
  for(let attempt=0;attempt<5;attempt++){
    const state=await readJson(key),counts={...(state.value?.counts||{})};
    counts[slug]=safeCount(Object.hasOwn(counts,slug)?counts[slug]:0)+1;
    try{
      await writeJson(key,{schema:1,counts},state.version);
      return counts[slug];
    }catch(error){
      if(error.status!==409||attempt===4)throw error;
      await new Promise(resolve=>setTimeout(resolve,20*(attempt+1)));
    }
  }
}
export default async function handler(req,res){
  if(blogSnapshotMode)return json(res,{paused:true,error:'블로그 반응 집계를 잠시 쉬고 있습니다.'},503);
  try{
    if(req.method!=='GET'&&req.method!=='POST')return json(res,{error:'지원하지 않는 요청입니다.'},405);
    if(req.method==='POST'&&(!allowedOrigin(req)||!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json')))
      return json(res,{error:'같은 홈페이지에서 요청해 주세요.'},403);
    const current=await loadState(),published=new Set(publicData(current.value).posts.map(post=>post.slug));
    if(req.method==='GET'){
      const state=await readJson(key),stored=state.value?.counts||{};
      const counts=Object.fromEntries([...published].map(slug=>[slug,safeCount(Object.hasOwn(stored,slug)?stored[slug]:0)]));
      return json(res,{counts});
    }
    const {slug}=await bodyJson(req,256);
    if(typeof slug!=='string'||slug.length>100||!slugPattern.test(slug)||!published.has(slug))throw new CmsError('발행된 글을 찾지 못했습니다.',404);
    return json(res,{slug,count:await increment(slug)});
  }catch(error){return fail(res,error);}
}
