import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {baseData,homeTemplate} from '../lib/cms-model.mjs';
import {renderBlog} from '../lib/blog-renderer.mjs';

const slug=baseData.posts.find(p=>p.status==='published').slug;
test('likes persist, remain idempotent under concurrent requests, and never expose voter IDs',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'maenswer-like-test-'));
  process.env.CMS_LOCAL_DIR=dir;
  const handler=(await import('../api/likes.mjs')).default;
  const server=http.createServer(handler);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  process.env.CMS_ORIGIN=origin;
  const visitor=randomUUID(),other=randomUUID();
  const get=(id=visitor)=>fetch(origin,{headers:id?{'X-Blog-Visitor':id}:{}}).then(r=>r.json());
  const post=(body,id=visitor,from=origin)=>fetch(origin,{method:'POST',headers:{Origin:from,'Content-Type':'application/json','X-Blog-Visitor':id},body:JSON.stringify(body)});
  try{
    assert.deepEqual((await get()).posts[slug],{count:0,liked:false});
    assert.equal((await post({slug,liked:true},visitor,'https://other.example')).status,403);
    assert.equal((await post({slug,liked:true},'')).status,400);
    assert.equal((await post({slug,liked:true},'bad')).status,400);
    assert.equal((await post({slug,liked:'true'})).status,400);
    assert.equal((await post(null)).status,400);
    assert.equal((await post({slug:'not-published',liked:true})).status,404);
    const draft=baseData.posts.find(p=>p.status!=='published').slug;
    assert.equal((await post({slug:draft,liked:true})).status,404);
    assert.equal((await get()).posts[draft],undefined);
    const responses=await Promise.all([post({slug,liked:true}),post({slug,liked:true}),post({slug,liked:true},other)]);
    for(const response of responses)assert.equal(response.status,200);
    assert.deepEqual((await get()).posts[slug],{count:2,liked:true});
    assert.deepEqual((await get('')).posts[slug],{count:2,liked:false});
    assert.deepEqual((await get(randomUUID())).posts[slug],{count:2,liked:false});
    const stored=await fs.readFile(path.join(dir,'cms/blog-likes.json'),'utf8');
    assert.ok(!stored.includes(visitor));assert.ok(!stored.includes(other));
    assert.ok(!JSON.stringify(await get()).includes(Object.keys(JSON.parse(stored).posts[slug])[0]));
    assert.equal((await post({slug,liked:false})).status,200);
    assert.equal((await post({slug,liked:false})).status,200);
    assert.deepEqual((await get()).posts[slug],{count:1,liked:false});
    assert.deepEqual((await get(other)).posts[slug],{count:1,liked:true});
    await post({slug,liked:false},other);
    assert.deepEqual((await get()).posts[slug],{count:0,liked:false});
    assert.equal((await fetch(origin,{method:'DELETE'})).status,405);
    await post({slug,liked:true});
    assert.deepEqual((await get()).posts[slug],{count:1,liked:true});
  }finally{
    await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});
  }
});

test('heart buttons accompany view counts in cards, title list and article',()=>{
  const post=baseData.posts.find(p=>p.slug===slug);
  const pages=renderBlog({...baseData,posts:[post]},homeTemplate);
  for(const file of ['blog/index.html','blog/'+slug+'/index.html']){
    const html=pages.get(file);
    assert.ok(html.includes('data-blog-view="'+slug+'"'));
    assert.ok(html.includes('data-blog-like="'+slug+'"'));
    assert.ok(html.includes('aria-pressed="false"'));
    assert.ok(html.includes('/assets/blog-likes.js'));
  }
  assert.equal(pages.get('blog/index.html').split('data-blog-like="').length-1,2);
});

async function browserHarness({storageBlocked=false,failWrite=false}={}){
  const code=await fs.readFile(new URL('../public/assets/blog-likes.js',import.meta.url),'utf8');
  const memory=new Map(),calls=[],pending=[];
  const buttons=Array.from({length:2},()=>({dataset:{blogLike:slug,likeTitle:'테스트 글'},attrs:{},count:{textContent:''},disabled:true,
    setAttribute(k,v){this.attrs[k]=v;},querySelector(){return this.count;},addEventListener(_,fn){this.click=fn;}}));
  let liked=false;
  const status={setAttribute(){},textContent:''};
  vm.runInNewContext(code,{
    document:{querySelectorAll:()=>buttons,createElement:()=>status,body:{append(){}}},window:{addEventListener(){}},Intl,Number,JSON,Map,Set,Date,
    crypto:{randomUUID},localStorage:{getItem:k=>{if(storageBlocked)throw Error('blocked');return memory.get(k);},setItem:(k,v)=>memory.set(k,v)},
    setTimeout:()=>0,clearTimeout(){},fetch:async(_,options)=>{
      calls.push(options);
      if(options.method==='POST'){
        if(failWrite)throw Error('Failed to fetch');
        await new Promise(resolve=>pending.push(resolve));
        liked=JSON.parse(options.body).liked;
        return {ok:true,json:async()=>({slug,count:liked?1:0,liked})};
      }
      return {ok:true,json:async()=>({posts:{[slug]:{count:liked?1:0,liked}}})};
    }
  });
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();return {buttons,calls,pending,flush,status};
}
test('browser synchronizes duplicated controls, ignores double clicks, and supports undo',async()=>{
  const h=await browserHarness();
  assert.ok(h.buttons.every(b=>!b.disabled&&b.count.textContent==='0'));
  h.buttons[0].click();h.buttons[1].click();
  assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
  assert.ok(h.buttons.every(b=>b.disabled));
  h.pending.shift()();await h.flush();
  assert.ok(h.buttons.every(b=>b.attrs['aria-pressed']==='true'&&b.count.textContent==='1'&&!b.disabled));
  h.buttons[1].click();h.pending.shift()();await h.flush();
  assert.ok(h.buttons.every(b=>b.attrs['aria-pressed']==='false'&&b.count.textContent==='0'));
  assert.deepEqual(h.calls.filter(c=>c.method==='POST').map(c=>JSON.parse(c.body).liked),[true,false]);
});
test('blocked storage shows totals without allowing duplicate anonymous likes',async()=>{
  const h=await browserHarness({storageBlocked:true});
  assert.ok(h.buttons.every(b=>b.disabled&&b.count.textContent==='0'));
  h.buttons[0].click();await h.flush();assert.equal(h.calls.length,1);
});
test('failed writes do not fabricate a like and restore the server state',async()=>{
  const h=await browserHarness({failWrite:true});
  h.buttons[0].click();await h.flush();
  assert.ok(h.buttons.every(b=>b.attrs['aria-pressed']==='false'&&b.count.textContent==='0'&&!b.disabled));
  assert.ok(h.status.textContent.includes('연결'));
});
