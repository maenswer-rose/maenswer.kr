import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {baseData,homeTemplate} from '../lib/cms-model.mjs';
import {renderBlog} from '../lib/blog-renderer.mjs';
import {renderContactSection} from '../lib/contact-renderer.mjs';
import {selectStats,statsTotals,statsCsv} from '../public/assets/blog-stats-data.js';
import {blogStats} from '../lib/blog-stats.mjs';

test('all blog pages reuse the working consultation form once without changing article content or feed',()=>{
  const sample=baseData.posts.find(p=>p.status==='published');
  const story={...sample,slug:'test-story-contact',category:'story',topic:'founder',title:'대표 스토리 상담'};
  const attitude={...sample,slug:'test-attitude-contact',category:'mindset',topic:'attitude',title:'사업가의 태도 상담'};
  const pages=renderBlog({...baseData,posts:[sample,story,attitude]},homeTemplate);
  const shared=homeTemplate.match(/<form id="contact-form"[\s\S]*?<\/form>/)[0];
  for(const [file,html] of pages){
    if(!file.startsWith('blog/')||!file.endsWith('.html'))continue;
    assert.ok(html.includes(shared),file+' same fields, action and privacy');
    assert.equal((html.match(/id="contact-form"/g)||[]).length,1,file);
    assert.ok(html.includes('빠른 상담이<br>필요하신가요?'));
    assert.ok(html.includes('<link rel="stylesheet" href="/assets/inquiry.css">'));
    assert.ok(html.includes('<script type="module" src="/assets/inquiry-form.js"></script>'));
    assert.ok(html.indexOf('id="contact-form"')<html.indexOf('<footer'));
    const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size,file+' unique IDs');
  }
  for(const post of [sample,story,attitude]){
    const html=pages.get('blog/'+post.slug+'/index.html');
    assert.ok(html.includes('data-blog-like="'+post.slug+'"'));
    assert.ok(html.indexOf('</article>')<html.indexOf('id="contact-form"'));
  }
  assert.ok(!pages.get('feed.xml').includes('contact-form'),'RSS remains article content only');
  assert.throws(()=>renderContactSection('<main></main>'),/shared consultation form/);
});

test('statistics filter, sort and export all matching posts with safe spreadsheet text',()=>{
  const rows=[
    {slug:'a',title:'첫 글',category:'story',categoryLabel:'대표스토리',datePublished:'2026-12-26T19:00:00Z',views:10,likes:2,inquiries:3},
    {slug:'b',title:'=HYPERLINK("bad")',category:'space',categoryLabel:'공간',datePublished:'2026-12-29T19:00:00Z',views:2,likes:5,inquiries:0},
    {slug:'c',title:'두 번째 글',category:'story',categoryLabel:'대표스토리',datePublished:'2026-12-28T19:00:00Z',views:30,likes:0,inquiries:1}
  ];
  assert.deepEqual(selectStats(rows).map(p=>p.slug),['b','a','c']);
  assert.deepEqual(selectStats(rows,{sort:'views'}).map(p=>p.slug),['c','a','b']);
  assert.deepEqual(selectStats(rows,{sort:'recent'}).map(p=>p.slug),['b','c','a']);
  assert.deepEqual(selectStats(rows,{sort:'inquiries'}).map(p=>p.slug),['a','c','b']);
  assert.deepEqual(selectStats(rows,{category:'story',search:'첫'}).map(p=>p.slug),['a']);
  assert.deepEqual(statsTotals(selectStats(rows,{category:'story'})),{posts:2,views:40,likes:2,inquiries:4});
  assert.deepEqual(statsTotals([]),{posts:0,views:0,likes:0,inquiries:0});
  assert.deepEqual(rows.map(p=>p.slug),['a','b','c'],'sorting does not mutate loaded data');
  const csv=statsCsv(rows);assert.equal(csv.charCodeAt(0),0xfeff);assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));assert.ok(csv.includes('2026-12-27'));
  assert.ok(csv.includes('https://maenswer.kr/blog/a/'));
  assert.ok(csv.includes('"상담 신청(보관 중)"'));
  assert.ok(csv.includes('"10","2","3","https://maenswer.kr/blog/a/"'));
});

test('inquiry attribution matches exact submitting article paths and counts each receipt only once',()=>{
  const data={categories:[],posts:[{slug:'sample',title:'글'},{slug:'sample-extra',title:'다른 글'}]};
  const record=(id,source)=>({id,fields:{source,name:'PRIVATE_NAME',phone:'PRIVATE_PHONE',message:'PRIVATE_MESSAGE'}});
  const records=[record('a','/blog/sample/ | 홈페이지'),record('a','/blog/sample/ | 홈페이지'),record('b','/blog/sample'),record('c','/blog/sample-extra/ | naver'),record('d','/ | /blog/sample/'),record('e','/contact/ | /blog/sample/'),record('f','/blog/ | sample'),record('g','https://other.example/blog/sample/'),record('h','/blog/sample/extra/'),record('i',undefined),record('j',{pathname:'/blog/sample/'}),record('k','/blog/unpublished/ | 홈페이지')];
  const result=blogStats(data,{}, {},records);
  assert.deepEqual(result.posts.map(p=>p.inquiries),[2,1]);
  assert.ok(!JSON.stringify(result).includes('PRIVATE_'));
});

test('statistics require owner auth, count accepted blog forms without retry duplicates, respect retention and omit private data',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'maenswer-stats-test-'));
  const setup=randomBytes(24).toString('hex');
  process.env.CMS_LOCAL_DIR=dir;process.env.CMS_SESSION_SECRET=randomBytes(48).toString('hex');
  process.env.CMS_SETUP_TOKEN_HASH=createHash('sha256').update(setup).digest('hex');
  for(const key of ['SOLAPI_API_KEY','SOLAPI_API_SECRET','SOLAPI_FROM','INQUIRY_SMS_TO'])delete process.env[key];
  const handler=(await import('../api/cms.mjs')).default,inquiryHandler=(await import('../api/inquiries.mjs')).default;
  const model=await import('../lib/inquiry-model.mjs');
  const server=http.createServer((req,res)=>req.url.startsWith('/api/inquiries')?inquiryHandler(req,res):handler(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;process.env.CMS_ORIGIN=origin;
  let cookie='',csrf='';
  const get=()=>fetch(origin+'?action=stats',{headers:{cookie}});
  const post=(action,body)=>fetch(origin+'?action='+action,{method:'POST',headers:{cookie,Origin:origin,'Content-Type':'application/json','X-CMS-CSRF':csrf},body:JSON.stringify(body)});
  const published=baseData.posts.find(p=>p.status==='published'),draft=baseData.posts.find(p=>p.status!=='published');
  const values={service:'기타 문의',name:'PRIVATE_NAME',phone:'01000000000',message:'PRIVATE_MESSAGE',details:{},consent:true,source:'/blog/'+published.slug+'/ | 홈페이지'};
  const submit=(challenge,fields=values)=>fetch(origin+'/api/inquiries?action=submit',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({challenge,values:fields})});
  const inquiryCount=async()=>((await (await get()).json()).posts.find(p=>p.slug===published.slug)).inquiries;
  try{
    assert.equal((await get()).status,401);
    const auth=await post('setup',{setupToken:setup,password:'Statistics test password only 2026!'});assert.equal(auth.status,200);
    cookie=auth.headers.get('set-cookie').split(';')[0];csrf=(await auth.json()).csrf;
    await fs.mkdir(path.join(dir,'cms'),{recursive:true});
    await fs.writeFile(path.join(dir,'cms/blog-view-counts.json'),JSON.stringify({counts:{[published.slug]:11,[draft.slug]:99,unpublished:99}}));
    await fs.writeFile(path.join(dir,'cms/blog-likes.json'),JSON.stringify({posts:{[published.slug]:{'private-voter-one':true,'private-voter-two':true},[draft.slug]:{'hidden-voter':true}}}));
    const response=await get();assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
    const stats=await response.json(),row=stats.posts.find(p=>p.slug===published.slug);
    assert.equal(row.views,11);assert.equal(row.likes,2);assert.equal(stats.posts.length,baseData.posts.filter(p=>p.status==='published').length);
    assert.ok(!stats.posts.some(p=>p.slug===draft.slug));assert.ok(!JSON.stringify(stats).includes('private-voter'));
    assert.ok(stats.posts.some(p=>p.views===0&&p.likes===0));
    assert.equal(row.inquiries,0);
    const token=model.createChallenge();
    assert.equal((await submit(token,{...values,consent:false})).status,400);
    assert.equal(await inquiryCount(),0,'failed form is not a lead');
    const saved=await submit(token);assert.equal(saved.status,201);const receipt=await saved.json();
    assert.equal((await submit(token)).status,200);
    assert.equal(await inquiryCount(),1,'retry shares the existing receipt');
    assert.equal((await submit(model.createChallenge())).status,201);
    assert.equal((await submit(model.createChallenge(),{...values,source:'/contact/ | /blog/'+published.slug+'/'})).status,201);
    assert.equal((await submit(model.createChallenge(),{...values,source:'/blog/'+draft.slug+'/ | 홈페이지'})).status,201);
    const expiredDate=new Date(Date.now()-366*86400000),expiredToken=model.createChallenge(expiredDate.getTime());
    await model.createInquiry(model.verifyChallenge(expiredToken,expiredDate.getTime()),model.normalizeInquiry(values),expiredDate);
    assert.equal(await inquiryCount(),2,'only retained article receipts count');
    const privateStats=JSON.stringify(await (await get()).json());
    for(const secret of ['PRIVATE_NAME','PRIVATE_MESSAGE','01000000000',receipt.id])assert.ok(!privateStats.includes(secret));
    await model.deleteInquiry(receipt.id,1);
    assert.equal(await inquiryCount(),1,'deletion removes the lead from statistics');
    await fs.writeFile(path.join(dir,'cms/blog-likes.json'),JSON.stringify({posts:{[published.slug]:{'private-voter-two':true}}}));
    assert.equal((await (await get()).json()).posts.find(p=>p.slug===published.slug).likes,1);
    await fs.writeFile(path.join(dir,'cms/posts.json'),JSON.stringify({schema:1,records:{[published.slug]:{draft:published,published:null}}}));
    assert.ok(!(await (await get()).json()).posts.some(p=>p.slug===published.slug));
    assert.equal((await post('logout',{})).status,200);
    cookie='';assert.equal((await get()).status,401);
  }finally{await new Promise(resolve=>server.close(resolve));await fs.rm(dir,{recursive:true,force:true});}
});
