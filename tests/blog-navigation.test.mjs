import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {baseData,homeTemplate} from '../lib/cms-model.mjs';
import {renderBlog} from '../lib/blog-renderer.mjs';
import {publicationData} from '../lib/blog-publication.mjs';
const visibleData=publicationData(baseData);

const code=fs.readFileSync(new URL('../public/assets/navigation.js',import.meta.url),'utf8');
const menus=JSON.parse(code.match(/^const menus=(.*);$/m)[1]);
const blog=menus.find(m=>m.label==='블로그');
const root='https://maenswer.kr';
test('all blog categories and topics link to their matching filtered list and anchor',()=>{
  assert.equal(blog.items.length,visibleData.categories.length+1);
  assert.equal(blog.items[0][1],'/blog/#blog-posts');
  for(const [i,c] of visibleData.categories.entries()){
    const item=blog.items[i+1],url=new URL(item[1],root);
    assert.equal(item[0],c.label);assert.equal(url.searchParams.get('category'),c.id);
    assert.equal(url.hash,'#blog-posts');assert.equal(item[5].length,c.topics.length);
    for(const [j,t] of c.topics.entries()){
      const topic=item[5][j],target=new URL(topic[1],root);
      assert.equal(topic[0],t.label);assert.equal(target.pathname,'/blog/');
      assert.equal(target.searchParams.get('category'),c.id);assert.equal(target.searchParams.get('topic'),t.id);
      assert.equal(target.hash,'#blog-posts');
    }
  }
  const html=renderBlog(visibleData,homeTemplate).get('blog/index.html');
  assert.match(html,/id="blog-posts"/);
  assert.ok(html.includes('/blog/?category=story&amp;topic=founder#blog-posts'));
});
function simulate({desktop=false,initial='https://maenswer.kr/'}={}){
  const header={dataset:{mobileOpen:'true'},contains:()=>true};
  const attr=new Map(),events=new Map(),navEvents=new Map(),navigated=[],scrolls=[];
  const classes={add(){},remove(){}};
  function el(){const values=new Map();return {classList:classes,hidden:true,addEventListener(name,fn){events.set(name,fn)},setAttribute(k,v){values.set(k,v)},getAttribute(k){return values.get(k)},focus(){}};}
  const groups=menus.map(()=>{const trigger=el(),dropdown=el(),listeners=new Map();return{trigger,dropdown,listeners,addEventListener(name,fn){listeners.set(name,fn)},querySelector(s){return s==='.nav-trigger'?trigger:dropdown},querySelectorAll(){return[]},contains(){return false}}});
  const nav={innerHTML:'',querySelectorAll:()=>groups,addEventListener(name,fn){navEvents.set(name,fn)}};
  const toggle=el(),origin=new URL(initial);
  const location={href:initial,pathname:origin.pathname,search:origin.search,assign(url){navigated.push(url)}};
  const document={getElementById:id=>({'site-header':header,'main-nav':nav,'mobile-toggle':toggle,'blog-posts':{scrollIntoView:()=>scrolls.push(true)}}[id]||null),body:{classList:classes},activeElement:null,addEventListener(){}};
  vm.runInNewContext(code,{window:{matchMedia:()=>({matches:desktop,addEventListener(){}})},document,location,URL,URLSearchParams,queueMicrotask});
  const group=groups[menus.findIndex(m=>m.label==='블로그')];
  group.listeners.get('focusout')({relatedTarget:null});
  function click(href){
    let prevented=false;
    const link={href:new URL(href,root).href,hasAttribute:()=>true};
    navEvents.get('click')({target:{closest:()=>link},button:0,preventDefault(){prevented=true}});
    assert.equal(prevented,true);
  }
  return {nav,header,navigated,scrolls,group,click};
}
test('mobile menu opens matching category links; focus loss cannot swallow a touch and selecting closes the menu',()=>{
  const {nav,header,navigated,group,click}=simulate();
  assert.ok(nav.innerHTML.includes('blog-menu-topic'));
  // Mobile focusout must not collapse the open group before native link activation.
  group.trigger.setAttribute('aria-expanded','true');group.dropdown.hidden=false;group.listeners.get('focusout')({relatedTarget:null});
  assert.equal(group.trigger.getAttribute('aria-expanded'),'true');assert.equal(group.dropdown.hidden,false);
  click('/blog/?category=story&topic=founder#blog-posts');
  assert.equal(header.dataset.mobileOpen,'false');
  assert.deepEqual(navigated,[root+'/blog/?category=story&topic=founder#blog-posts']);
});
test('desktop activation and reselecting the current category use the real destination',()=>{
  const d=simulate({desktop:true});
  d.group.trigger.setAttribute('aria-expanded','true');d.group.dropdown.hidden=false;d.group.listeners.get('focusout')({relatedTarget:null});
  assert.equal(d.group.dropdown.hidden,false);
  d.click('/blog/?category=story#blog-posts');
  assert.deepEqual(d.navigated,[root+'/blog/?category=story#blog-posts']);
  const same=simulate({initial:root+'/blog/?category=story#blog-posts'});
  same.click('/blog/?category=story#blog-posts');
  assert.deepEqual(same.navigated,[]);
  assert.equal(same.scrolls.length,1);
});
