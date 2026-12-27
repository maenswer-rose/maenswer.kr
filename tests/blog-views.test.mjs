import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import vm from 'node:vm';
import {baseData,homeTemplate} from '../lib/cms-model.mjs';
import {renderBlog} from '../lib/blog-renderer.mjs';

test('story and attitude graphics have captions only, no consultation box; service articles unchanged',()=>{
  const attitude=baseData.posts.find(p=>p.slug==='rose-attitude-01-book-chapter');
  const story={...structuredClone(attitude),category:'story',topic:'founder',slug:'test-story',title:'테스트 대표 스토리'};
  const space=baseData.posts.find(p=>p.status==='published'&&p.category==='space');
  const pages=renderBlog({...baseData,posts:[attitude,story,space]},homeTemplate);
  for(const p of [attitude,story]){
    const html=pages.get('blog/'+p.slug+'/index.html');
    assert.ok(html.includes(attitude.images[0].caption));
    assert.ok(!html.includes('인공지능으로 제작한 연출 이미지'));
    assert.ok(!html.includes('이미지를 누르면 크게 볼 수 있습니다'));
    assert.ok(!html.includes('class="article-contact"'));
    assert.ok(html.includes('class="article-links"'));
    assert.ok(html.includes('빠른 상담'));
    assert.ok(html.includes('data-blog-view="'+p.slug+'"'));
  }
  const service=pages.get('blog/'+space.slug+'/index.html');
  assert.ok(service.includes('이미지를 누르면 크게 볼 수 있습니다'));
  assert.ok(service.includes('class="article-contact"'));
  assert.ok(pages.get('blog/index.html').includes('data-blog-view="'+attitude.slug+'"'));
});

test('view counter stores only aggregate counts and accepts published same-origin requests',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'maenswer-view-test-'));
  process.env.CMS_LOCAL_DIR=dir;
  const handler=(await import('../api/views.mjs')).default;
  const server=http.createServer(handler);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  process.env.CMS_ORIGIN=origin;
  const published=baseData.posts.find(p=>p.status==='published').slug;
  const draft=baseData.posts.find(p=>p.status!=='published').slug;
  const get=()=>fetch(origin).then(r=>r.json());
  const post=(slug,from=origin)=>fetch(origin,{method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify({slug})});
  try{
    assert.equal((await get()).counts[published],0);
    assert.equal((await get()).counts[draft],undefined);
    assert.equal((await post(draft)).status,404);
    assert.equal((await post(published,'https://other.example')).status,403);
    assert.equal((await post('not-a-real-post')).status,404);
    const results=await Promise.all([post(published),post(published),post(published)]);
    for(const response of results)assert.equal(response.status,200);
    assert.equal((await get()).counts[published],3);
    assert.equal((await get()).counts[published],3);
    const data=JSON.parse(await fs.readFile(path.join(dir,'cms/blog-view-counts.json'),'utf8'));
    assert.deepEqual(data,{schema:1,counts:{[published]:3}});
  }finally{await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});}
});
test('browser counts an opened article once per tab session, and listing or reload reads only',async()=>{
  const code=await fs.readFile(new URL('../public/assets/blog-views.js',import.meta.url),'utf8');
  const memory=new Map(),calls=[];
  const slug='test-post';
  const run=async page=>{
    const label={dataset:{blogView:slug},textContent:'조회수 —'};
    vm.runInNewContext(code,{document:{querySelectorAll:()=>[label],body:{dataset:{blogPage:page}},visibilityState:'visible'},sessionStorage:{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)},Intl,Number,JSON,fetch:async(_,options)=>{
      calls.push(options.method||'GET');return {ok:true,json:async()=>options.method==='POST'?{slug,count:1}:{counts:{[slug]:1}}};
    }});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(label.textContent,'조회수 1');
  };
  await run('article');await run('article');await run('list');
  assert.deepEqual(calls,['POST','GET','GET']);
});
