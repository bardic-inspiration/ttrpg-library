import {JSDOM,VirtualConsole} from 'jsdom';import fs from 'fs';
const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>errs.push(e.message+' '+(e.detail?.stack||e.stack||'').split('\n').slice(0,3).join(' | ')));
const dom=new JSDOM(fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;await new Promise(r=>setTimeout(r,50));
w.HTMLElement.prototype.scrollIntoView=()=>{};w.scrollTo=()=>{};
const fire=(el,type)=>el.dispatchEvent(new w.Event(type,{bubbles:true}));
const G=s=>d.querySelector('#gview '+s),GA=s=>[...d.querySelectorAll('#gview '+s)];
const rules=()=>GA('.rules .line').map(e=>e.textContent).join(' / ');
d.querySelector('[data-tab=item]').click();
console.log('stat blocks:',G('.sblk').textContent.replace(/\s+/g,' '));
G('.sblk [data-gline="spells"]').click();console.log(' spell link opens spells editor:',!!G('.ed [data-f="spells.0.spell"]'));G('[data-gclose]').click();
// remove variants until one
G('[data-gline="rv"]').click();G('[data-gdel="rarityVariants.2"]').click();G('[data-gline="rv"]').click();G('[data-gdel="rarityVariants.1"]').click();
console.log('one variant:',G('.eyebrow').textContent,'|',GA('.dl dd').map(e=>e.textContent).find(t=>t.includes('saved')),'|',rules());
d.querySelector('[data-tab=class]').click();const pc=()=>G('[data-gcyc="spellcasting.progression"]');
const seen=[];for(let i=0;i<3;i++){pc().click();seen.push(pc().textContent)}console.log('prog cycle:',seen.join(' > '),'| tabs',GA('.stab b').map(e=>e.textContent).join(''));
console.log('errors',errs);
