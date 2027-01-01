import {blogSnapshotMode} from '../lib/blog-mode.mjs';
import {publicationData} from '../lib/blog-publication.mjs';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import {renderBlog} from '../lib/blog-renderer.mjs';
import {renderNewsPages} from '../lib/news-renderer.mjs';
import {enhanceSeo,homeDescription,defaultImage} from '../lib/seo.mjs';
import {siteOrigin} from '../lib/site-config.mjs';
import {validateSpacePhotos} from './validate-space-photos.mjs';
import {enhanceCustomerContacts,enhanceHomeContacts} from '../lib/contact-channels.mjs';
import {renderContactPage} from '../lib/contact-renderer.mjs';

const root=path.resolve(import.meta.dirname,'..'), dist=path.join(root,'public');
let data=JSON.parse(fs.readFileSync(path.join(root,'content/blog-posts.json'),'utf8'));
const base=siteOrigin;
const published=post=>post.status==='published';
const posts=[...data.posts].sort((a,b)=>Number(published(b))-Number(published(a)));
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const absolute=url=>new URL(url,base+'/').href;
const url=post=>`/blog/${post.slug}/`;
const categoryUrl=(category,topic)=>'/blog/?'+new URLSearchParams({category,...(topic?{topic}:{})});
const categoryById=new Map(data.categories.map(c=>[c.id,c]));
// Keep earlier image URLs valid while new shares use the crop-safe banner.
const sharingImage=path.join(dist,new URL(defaultImage).pathname.slice(1));
const legacySharingImage=await sharp(sharingImage).jpeg({quality:92,mozjpeg:true}).toBuffer();
for(const filename of ['maenswer-company-og-v1.jpg','maenswer-company-og-v2.jpg','maenswer-company-og-v3.jpg','maenswer-company-og-v4.jpg','maenswer-company-og-v5.jpg','maenswer-consultation-og.jpg']){
  fs.writeFileSync(path.join(dist,'assets/brand',filename),legacySharingImage);
}

const homePath=path.join(dist,'index.html');
let home=fs.readFileSync(homePath,'utf8');
validateSpacePhotos({root,data,home});

const slugs=new Set(), titles=new Set();
for(const post of posts){
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)||slugs.has(post.slug)||titles.has(post.title))throw Error('Duplicate or invalid article: '+post.slug);
  slugs.add(post.slug);titles.add(post.title);
  const category=categoryById.get(post.category);
  if(!category?.topics.some(t=>t.id===post.topic))throw Error(post.slug+': unknown category or topic.');
  if(!Array.isArray(post.images)) { if(published(post))throw Error(post.slug+': published images are missing.'); continue; }
  const expected=new Set(['hero',...post.sections.map(s=>s.id)]), seen=new Set();
  const imageSources=new Set();
  for(const image of post.images){
    if(!expected.has(image.placement))throw Error(post.slug+': unknown image placement.');
    seen.add(image.placement);
    if(imageSources.has(image.src))throw Error(post.slug+': duplicate image within the article.');
    imageSources.add(image.src);
    if(typeof image.src!=='string'||!(image.src.startsWith(`/assets/blog/${post.slug}/`)||(image.sourcePhotoId&&image.src.startsWith('/assets/maenswer-space/')))||image.src.includes('..'))throw Error(post.slug+': invalid image path.');
    if(!fs.existsSync(path.join(dist,image.src.slice(1))))throw Error(post.slug+': missing image '+image.src);
    if(!image.alt?.trim()||!image.caption?.trim()||!image.disclosure?.trim()||!['photo','card','cover'].includes(image.kind))throw Error(post.slug+': image explanation or type missing.');
    if(!Number.isInteger(image.width)||!Number.isInteger(image.height)||image.width<1||image.height<1)throw Error(post.slug+': missing image dimensions.');
  }
  if(seen.size!==expected.size||post.images.filter(i=>i.placement==='hero').length!==1)throw Error(post.slug+': each section and the introduction need an image.');
  if(published(post)){
    const characterSeries=post.category==='mindset'&&post.series==='rose-book'&&post.requiresRealSpacePhotos===false;
    if(!characterSeries){
      if(post.images.filter(i=>i.kind==='photo').length<5||post.images.filter(i=>i.kind==='card').length<5)throw Error(post.slug+': five actual photographs and five infographics are required.');
      if(new Set(post.images.filter(i=>i.kind==='photo').map(i=>i.sourcePhotoId)).size<5)throw Error(post.slug+': use five different actual photographs.');
    }
    if(post.tags?.length!==5||new Set(post.tags).size!==5||post.tags.some(t=>typeof t!=='string'||!/^[가-힣a-zA-Z0-9]+$/.test(t)))throw Error(post.slug+': five distinct relevant tags are required.');
    if(!post.datePublished||!post.dateModified||Number.isNaN(Date.parse(post.datePublished))||Number.isNaN(Date.parse(post.dateModified))||!Array.isArray(post.sources)||post.sources.length<2)throw Error(post.slug+': publication dates or evidence missing.');
    if(post.sections.some(s=>s.refs?.some(n=>!Number.isInteger(n)||n<1||n>post.sources.length)))throw Error(post.slug+': source reference is missing.');
  }else if(post.images.length!==5)throw Error(post.slug+': preserve the five existing draft images.');
}

// Validate preserved source records above, then select only visible articles.
data=publicationData(data,{snapshot:blogSnapshotMode});
const live=data.posts.filter(published),drafts=data.posts.filter(post=>!published(post));
const count=(category,topic)=>live.filter(p=>p.category===category&&(!topic||p.topic===topic)).length;
const filters='<div class="blog-filters" aria-label="블로그 분야 선택"><button class="filter" type="button" data-filter="all" aria-pressed="true">전체</button>'+data.categories.map(c=>`<button class="filter" type="button" data-filter="${esc(c.id)}" aria-pressed="false">${esc(c.label)}</button>`).join('')+'</div>';
home=home.replace(/<div class="blog-filters"[^>]*>[\s\S]*?<\/div>/,filters)
  .replace(/(?:첫 \d+편의 작성 초안입니다\.|발행 글 \d+편과 작성 초안 \d+편입니다\.)/,`발행 글 ${live.length}편과 작성 초안 ${drafts.length}편입니다.`)
  .replace(/(<span class="blog-count" id="blog-count" aria-live="polite">)전체 \d+편(<\/span>)/,`$1전체 ${live.length}편$2`);
if(!home.includes('/assets/editor-link.js'))home=home.replace('</body>','<script src="/assets/editor-link.js"></script></body>');
home=enhanceSeo(home,{pathname:'/',description:homeDescription});
home=enhanceCustomerContacts(enhanceHomeContacts(home));
home=home.replace('맨써컴퍼니 홈페이지 미리보기','맨써컴퍼니 홈페이지').replace(/발행 글 \d+편과 작성 초안 \d+편입니다\./,`발행 글 ${live.length}편입니다.`);
home=home.replace(/ data-blog-snapshot="true"/g,'');
if(blogSnapshotMode){
  home=home.replace(/<body(?![^>]*data-blog-snapshot)/,'<body data-blog-snapshot="true"');
  home=home.replace(/발행 글 \d+편입니다\./,`발행 글 ${live.length}편입니다.`);
}
fs.writeFileSync(homePath,home);
fs.mkdirSync(path.join(dist,'contact'),{recursive:true});
fs.writeFileSync(path.join(dist,'contact/index.html'),renderContactPage(home));
const navigationPath=path.join(dist,'assets/navigation.js');
let navigation=fs.readFileSync(navigationPath,'utf8');
const menusMatch=navigation.match(/^const menus=(.*);$/m);
if(!menusMatch)throw Error('Shared navigation is missing.');
const menus=JSON.parse(menusMatch[1]),blogMenu=menus.find(m=>m.label==='블로그');
blogMenu.items=[['전체 글','/blog/#blog-posts','카테고리와 검색으로 찾아보기'],...data.categories.map(c=>[c.label,'/blog/?'+new URLSearchParams({category:c.id})+'#blog-posts',c.description,null,null,c.topics.map(t=>[t.label,'/blog/?'+new URLSearchParams({category:c.id,topic:t.id})+'#blog-posts',''])])];
fs.writeFileSync(navigationPath,navigation.replace(menusMatch[0],'const menus='+JSON.stringify(menus)+';'));
// Remove obsolete generated pages so withdrawn/draft articles cannot survive a build.
fs.rmSync(path.join(dist,'blog'),{recursive:true,force:true});
for(const [file,contents] of renderBlog(data,home,{snapshot:blogSnapshotMode})){const target=path.join(dist,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,contents);}
for(const [file,contents] of renderNewsPages(home,data)){const target=path.join(dist,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,contents);}
// Vercel serves existing files before rewrites. Keep published blog files in
// snapshot recovery mode; live mode continues to use the private CMS store.
if(process.env.VERCEL==='1'||process.env.CMS_DEPLOY_RUNTIME==='1'){
  if(!blogSnapshotMode)fs.rmSync(path.join(dist,'blog'),{recursive:true,force:true});
  fs.rmSync(path.join(dist,'news'),{recursive:true,force:true});
  for(const file of blogSnapshotMode?[]:['assets/blog-data.js','sitemap.xml','feed.xml'])fs.rmSync(path.join(dist,file),{force:true});
}
console.log(JSON.stringify({posts:posts.length,published:live.length,drafts:drafts.length,output:'public/blog'}));
