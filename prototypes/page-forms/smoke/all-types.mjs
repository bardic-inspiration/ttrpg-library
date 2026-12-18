import {JSDOM,VirtualConsole} from 'jsdom';import fs from 'fs';
const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>errs.push(e.message+' '+(e.detail?.stack||e.stack||'').split('\n').slice(0,3).join(' | ')));
const dom=new JSDOM(fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;await new Promise(r=>setTimeout(r,50));w.addEventListener('error',e=>errs.push(e.message));
w.HTMLElement.prototype.scrollIntoView=()=>{};w.scrollTo=()=>{};
const fire=(el,type)=>el.dispatchEvent(new w.Event(type,{bubbles:true}));
const G=s=>d.querySelector('#gview '+s),GA=s=>[...d.querySelectorAll('#gview '+s)];
const txt=()=>G('#gsheet').textContent.replace(/\s+/g,' ').slice(0,160);
console.log('creature visible', !d.querySelector('#v-creature').hidden, d.querySelector('[data-o=eyebrow]').textContent);
for(const t of ['spell','item','class','subclass','species','background','feat','condition','equipment']){
  d.querySelector(`[data-tab=${t}]`).click();
  const lines=GA('[data-gline]').map(e=>e.dataset.gline);
  let opened=0;for(const id of [...new Set(lines)]){const el=G(`[data-gline="${id}"]`);if(!el)continue;el.click();if(G('.ed'))opened++;const c=G('[data-gclose]');c&&c.click()}
  // toggles/chips/cycles
  for(const sel of ['[data-gtog]','[data-gcyc]','[data-garr]','[data-garea]','[data-gm]']){const b=G(sel);if(b){b.click();const b2=G(sel);b2&&b2.click()}}
  // scrub by keyboard on first number
  const n=G('[data-gs]');let nv='';if(n){n.focus();n.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));nv=G(`[data-f="${n.dataset.f}"]`).value}
  // add buttons
  let adds=0;for(const b of GA('[data-gadd]').slice(0,6)){const s=b.dataset.gadd;const el=G(`[data-gadd="${s}"]`);if(el){el.click();adds++}}
  const close=G('[data-gclose]');close&&close.click();
  // name typing keeps focus
  const nm=G('[data-f=name]');nm.focus();nm.value='Test '+t;fire(nm,'input');
  console.log(t,'| lines',lines.length,'opened',opened,'| num',n?.dataset.f,nv,'| adds',adds,'| focus kept',d.activeElement?.dataset?.f==='name','|',G('.eyebrow').textContent,'|',d.title);
}
// spell specifics
d.querySelector('[data-tab=spell]').click();
let lv=G('[data-ix]');lv.focus();lv.value='0';fire(lv,'input');console.log('cantrip:',G('.eyebrow').textContent,'| callout',G('.callout .label')?.textContent||G('[data-gopen]')?.textContent);
lv=G('[data-ix]');lv.value='Level 5';fire(lv,'input');console.log('L5:',G('.eyebrow').textContent);
const r=G('[data-grange]');r.value='self';fire(r,'input');console.log('range self:',G('[data-grange]').value,!!G('[data-f="range.feet"]'));
const du=G('[data-gdur]');du.value='instantaneous';fire(du,'input');console.log('dur:',G('[data-gdur]').value,!!G('[data-f="duration.amount"]'));
const cu=G('[data-gunit]');cu.value='reaction';fire(cu,'input');console.log('reaction trigger field:',!!G('[data-f="castingTime.trigger"]'));
// equipment group switching
d.querySelector('[data-tab=equipment]').click();
for(const g of ['medium-armor','artisans-tools','mounts-and-other-animals','airborne-and-waterborne-vehicles','adventuring-gear','martial-ranged-weapons']){const s=G('[data-f=group]');s.value=g;fire(s,'input');console.log(g,'->',[...d.querySelectorAll('#gview .dl dt')].map(x=>x.textContent).join(', '))}
// class table
d.querySelector('[data-tab=class]').click();
console.log('class rows',GA('.prog tbody tr').length,'cols',GA('.prog thead th').length, G('.prog tbody tr:nth-child(5)').textContent.replace(/\s+/g,' '));
G('.fl').click();console.log('feature editor open via table:',!!G('.ed [data-f="features.0.name"]'));
const pc=G('[data-gcyc="spellcasting.progression"]');pc.click();console.log('prog->',G('[data-gcyc="spellcasting.progression"]').textContent,G('.prog tbody tr:nth-child(3) .der').textContent);
// problems goto
for(const t of ['spell','item','class','subclass','species','background','feat','condition','equipment']){d.querySelector(`[data-tab=${t}]`).click();for(const b of GA('[data-ggoto]')){const id=b.dataset.ggoto;G(`[data-ggoto="${id}"]`).click();if(!G('.ed')&&!G(`[data-f="${id}"]`))console.log('goto fails',t,id)}}
// back to creature
d.querySelector('[data-tab=creature]').click();console.log('creature back',!d.querySelector('#v-creature').hidden,d.querySelector('#gview').hidden,d.querySelector('[data-o=eyebrow]').textContent);
console.log('errors',errs);
