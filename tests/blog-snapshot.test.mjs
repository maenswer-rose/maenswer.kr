import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {blogSnapshotMode} from '../lib/blog-mode.mjs';
import {baseData} from '../lib/cms-model.mjs';
import publicPage from '../api/public.mjs';
import cms from '../api/cms.mjs';
import views from '../api/views.mjs';
import likes from '../api/likes.mjs';

const response=()=>({statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},end(value){this.body=value;}});
test('recovery serves only published snapshot articles while all storage access is unavailable',{skip:!blogSnapshotMode},async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=()=>{assert.fail('Recovery must not request Blob or another service');};
  try{
    const published=baseData.posts.filter(p=>p.status==='published');
    for(const view of ['home','list','data','sitemap','feed']){
      const res=response();await publicPage({method:'GET',url:'/?view='+view},res);
      assert.equal(res.statusCode,200,view);assert.ok(res.body);
      if(['home','list'].includes(view))assert.match(res.body,/data-blog-snapshot="true"/);
      if(view==='list'){assert.ok(!res.body.includes('/assets/blog-views.js'));assert.ok(!res.body.includes('data-blog-like='));}
      if(view==='data'){
        const data=JSON.parse(res.body.match(/window\.MAENSWER_BLOG\s*=\s*([\s\S]*);\s*$/)[1]);
        assert.equal(data.posts.length,published.length);
        assert.ok(data.posts.every(p=>p.status==='published'));
      }
    }
    for(const post of published){
      const res=response();await publicPage({method:'GET',url:'/?view=article&slug='+post.slug},res);
      assert.equal(res.statusCode,200,post.slug);assert.ok(res.body.includes(post.title));
      for(const media of [...(post.images||[]),...(post.thumbnail?[post.thumbnail]:[])]){
        assert.ok(media.src.startsWith('/assets/'),post.slug+' must not need private media');
        assert.ok(fs.existsSync(new URL('../public'+media.src,import.meta.url)),media.src);
      }
    }
    for(const slug of [...baseData.posts.filter(p=>p.status!=='published').map(p=>p.slug),'founder-story-01-jeju-new-beginning','missing-post']){
      const res=response();await publicPage({method:'GET',url:'/?view=article&slug='+slug},res);assert.equal(res.statusCode,404,slug);
    }
    const head=response();await publicPage({method:'HEAD',url:'/?view=list'},head);assert.equal(head.statusCode,200);assert.equal(head.body,undefined);
  }finally{globalThis.fetch=originalFetch;}
});
test('publication uploads and reaction counters pause before reading or writing storage',{skip:!blogSnapshotMode},async()=>{
  const originalFetch=globalThis.fetch;globalThis.fetch=()=>assert.fail('Paused endpoints must not access storage');
  try{
    for(const action of ['import','import-media','save','upload','video-part']){
      const res=response();await cms({method:'POST',url:'/?action='+action,headers:{},body:{}},res);
      assert.equal(res.statusCode,503);assert.match(res.body,/발행과 편집/);
    }
    for(const handler of [views,likes])for(const method of ['GET','POST']){
      const res=response();await handler({method,url:'/',headers:{}},res);assert.equal(res.statusCode,503);assert.equal(JSON.parse(res.body).paused,true);
    }
  }finally{globalThis.fetch=originalFetch;}
});
