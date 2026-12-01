"""Builds the prototype's data from the built site.

Run `npm run build` first (production base), then: python3 prototype/extract.py
It reads site/dist, config/types.json, and the ruleset's phrase book, and writes
prototype/data/: index.json, one <type>.json of rendered entry markup per type,
rules.json, config.json, and vocab.json. Needs lxml (pip install lxml).
"""
import json, os, re, sys, glob
from lxml import html, etree
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
ROOT = os.path.join(REPO, 'site', 'dist')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'data')
os.makedirs(OUT, exist_ok=True)
BASE='/ttrpg-library/dnd-5e-2024/'
def rewrite(el):
    for a in el.iter('a'):
        h=a.get('href') or ''
        if h.startswith(BASE):
            rest=h[len(BASE):]
            m=re.match(r'rules/([\w-]+)/(?:#(.*))?$',rest)
            if m:
                a.set('data-rule', m.group(2) or m.group(1)); a.set('data-page', m.group(1)); a.set('href','#rules-'+m.group(1))
                continue
            m=re.match(r'([\w-]+)/([\w-]+)/$',rest)
            if m:
                a.set('data-ref', m.group(1)+'/'+m.group(2)); a.set('href','#'+m.group(1)+'--'+m.group(2)); continue
            a.set('href','#')
    for e in el.iter():
        if not isinstance(e.tag,str): continue
        for k in list(e.attrib):
            if k.startswith('data-astro') or k=='style': del e.attrib[k]
    for isl in el.xpath('.//astro-island|.//script|.//style|.//astro-slot'):
        isl.getparent().remove(isl)
    return el
def ser(el): return html.tostring(el,encoding='unicode')
lib=json.load(open(ROOT+'/library.json'))
index=[]; bytype={}
for r in lib:
    url=r['url'];
    if not url.startswith(BASE): continue
    if '#' in url:
        index.append({'id':r['id'],'type':r['type'],'name':r['name'],'summary':r['summary'],'source':r['source'],'author':r['author'],'image':r['image'],'diagram':None,'facets':r['facets'],'createdAt':r['createdAt'],'sub':None,'rule':url.split('#')[1],'page':url.split('/rules/')[1].split('/')[0]})
        continue
    f=ROOT+url.replace('/ttrpg-library','')+'index.html'
    if not os.path.exists(f): print('missing',f); continue
    doc=html.parse(f).getroot()
    art=doc.xpath('//article[contains(@class,"entry-detail")]')[0]
    rewrite(art)
    hdr=art.xpath('./header')[0]; subtitle=None
    body=[]; refs=[]
    for ch in art:
        cls=ch.get('class') or ''
        if ch is hdr or 'provenance' in cls: continue
        # links section
        if ch.xpath('.//details[contains(@class,"entry-detail__refs")]') and ch.tag=='section' and 'statblock' not in cls:
            for d in ch.xpath('.//details[contains(@class,"entry-detail__refs")]'):
                lab=''.join(d.xpath('./summary//text()')).strip()
                items=[{'ref':a.get('data-ref'),'rule':a.get('data-rule'),'page':a.get('data-page'),'name':a.text_content()} for a in d.xpath('.//a')]
                refs.append({'label':lab,'items':items})
            continue
        body.append(ser(ch))
    prov=''.join(art.xpath('.//p[contains(@class,"provenance")]//text()')).strip()
    sub=art.xpath('.//p[contains(@class,"statblock-header__subtitle")]')
    rec={'id':r['id'],'type':r['type'],'name':r['name'],'summary':r['summary'],'source':r['source'],'author':r['author'],'image':r['image'],'diagram':r.get('diagram'),'facets':r['facets'],'createdAt':r['createdAt'],'sub':sub[0].text_content().strip() if sub else None}
    index.append(rec)
    bytype.setdefault(r['type'],{})[r['id']]={'body':''.join(body),'refs':refs,'prov':prov}
json.dump(index,open(OUT+'/index.json','w'),separators=(',',':'))
for t,v in bytype.items(): json.dump(v,open(f'{OUT}/{t}.json','w'),separators=(',',':'))
# rules
rules={}; pages=[]
for p in sorted(glob.glob(ROOT+'/dnd-5e-2024/rules/*/index.html')):
    slug=p.split('/')[-2]
    doc=html.parse(p).getroot()
    main=doc.xpath('//main')[0]; rewrite(main)
    h1=main.xpath('.//h1')[0].text_content().strip()
    secs=[]
    for s in main.xpath('.//section[@id]'):
        h=s.xpath('./h2|./h3')
        if not h: continue
        title=h[0].text_content().strip()
        bod=s.xpath('./div[contains(@class,"text-section__body")]')
        b=ser(bod[0]) if bod else ''.join(ser(c) for c in s if c is not h[0])
        secs.append({'id':s.get('id'),'title':title,'kind':s.get('data-type'),'body':b})
        rules[s.get('id')]={'title':title,'page':slug,'pageTitle':h1,'body':b}
    if not secs:
        # whole page
        rules[slug]={'title':h1,'page':slug,'pageTitle':h1,'body':''}
    pages.append({'slug':slug,'title':h1,'sections':[{'id':x['id'],'title':x['title']} for x in secs]})
json.dump({'pages':pages,'rules':rules},open(OUT+'/rules.json','w'),separators=(',',':'))
# type registry and phrase book, trimmed to what the prototype reads
reg = json.load(open(os.path.join(REPO, 'config', 'types.json')))['dnd-5e-2024']
keep = ('path', 'label', 'kind', 'format', 'order', 'ref', 'vocabulary', 'cardOnly')
cfg = {'label': reg['label'], 'types': {k: {'label': v['label'], 'plural': v['plural'],
       'facets': [{x: f[x] for x in keep if x in f} for f in v['facets']],
       'filters': v.get('filters', []), 'defaultSort': v.get('defaultSort'), 'cardFields': v.get('cardFields', [])}
       for k, v in reg['types'].items()}}
json.dump(cfg, open(OUT + '/config.json', 'w'))
phrases = json.load(open(os.path.join(REPO, 'rulesets', 'dnd-5e-2024', 'phrases.json')))
json.dump(phrases['vocabulary'], open(OUT + '/vocab.json', 'w'))
print(len(index),'entries')
