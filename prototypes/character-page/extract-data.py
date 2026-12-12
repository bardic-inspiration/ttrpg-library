import re,html,json,os
from bs4 import BeautifulSoup, NavigableString, Tag
D='/home/user/ttrpg-library/site/dist/dnd-5e-2024'
C='/home/user/ttrpg-library/content/dnd-5e-2024'
def un(v):
    if isinstance(v,list) and len(v)==2 and v[0]==0: return un(v[1])
    if isinstance(v,list) and len(v)==2 and v[0]==1: return [un(x) for x in v[1]]
    if isinstance(v,dict): return {k:un(x) for k,x in v.items()}
    return v
def soup(p): return BeautifulSoup(open(p).read(),'html.parser')
def J(p): return json.load(open(f'{C}/{p}.json'))
def strip(h): return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',h))).strip().replace(' ,',',').replace(' .','.').replace(' ;',';')
MINUS='−'
SKILL_AB={'Athletics':'STR','Acrobatics':'DEX','Sleight of Hand':'DEX','Stealth':'DEX','Arcana':'INT','History':'INT','Investigation':'INT','Nature':'INT','Religion':'INT','Animal Handling':'WIS','Insight':'WIS','Medicine':'WIS','Perception':'WIS','Survival':'WIS','Deception':'CHA','Intimidation':'CHA','Performance':'CHA','Persuasion':'CHA'}
def parts(el):
    out=[]
    for n in el.children:
        if isinstance(n,NavigableString):
            t=str(n)
            if t: out.append({'t':t,'l':False})
        elif n.name=='a': out.append({'t':n.get_text(),'l':True})
        elif n.name=='span' and 'die' in (n.get('class') or []): out.append({'t':n.get('data-die'),'l':False})
        elif n.name in('em','strong'): out+=parts(n)
        else: out.append({'t':n.get_text(),'l':False})
    # merge adjacent non-links
    m=[]
    for p in out:
        if m and not p['l'] and not m[-1]['l']: m[-1]['t']+=p['t']
        else: m.append(p)
    return m

def klass(cid, subid):
    h=open(f'{D}/class/{cid}/index.html').read()
    m=re.search(r'<astro-island[^>]*ClassProgression[^>]*props="([^"]*)"',h)
    p={k:un(v) for k,v in json.loads(html.unescape(m.group(1))).items() if not k.startswith('data-')}
    lv=[]
    for L in p['levels']:
        nums=[['PB',L['pb']]]+[[c['name'],c['value']] for c in L['columns']]
        if 'cantrips' in L and L['cantrips'] is not None: nums.append([p['labels']['cantrips'],str(L['cantrips'])])
        if 'prepared' in L and L['prepared'] is not None: nums.append([p['labels']['prepared'],str(L['prepared'])])
        if L.get('spellSlotsText'): nums.append([p['labels']['spellSlots'],L['spellSlotsText']])
        if L.get('pactSlotsText'): nums.append([p['labels']['pactSlots'],L['pactSlotsText']])
        lv.append({'n':L['level'],'nums':nums,'sub':L['subclass'],'f':[[f['name'],strip(f['summaryHtml'])] for f in L['features']],'earlier':[e['name'] for e in L['earlier']]})
    sc=[s for s in p['subclasses'] if s['id']==subid][0]
    ov={str(x['level']):[f['name'] for f in x['features']] for x in sc['featuresByLevel']}
    return {'label':p['labels']['sliderLabel'],'subName':sc['name'],'levels':lv,'overlay':ov}

def ref(r): t,i=r.split('/'); return J(r)
PAGES={}
def gear(ids):
    out=[]
    for r in ids:
        slug=r['ref'].split('/')[1]; hit=None
        for pg in ('weapons','armor'):
            if pg not in PAGES: PAGES[pg]=soup(f'{D}/rules/{pg}/index.html')
            e=PAGES[pg].find(id='equipment-'+slug)
            if e and e.find('dl'): hit=e; break
        if hit is None:
            nm=slug.replace('-',' ').title(); cells={}
            for t in PAGES['armor'].find_all('table'):
                hs=[th.get_text(strip=True) for th in t.find('tr').find_all('th')]
                if hs[:2]!=['Name','Armor Class']: continue
                for tr in t.find_all('tr')[1:]:
                    c=tr.find_all(['th','td'])
                    if c[0].get_text(strip=True)==nm:
                        for h,x in zip(hs[1:],c[1:]): cells[h]=[{'t':x.get_text(' ',strip=True),'l':False}]
            out.append({'name':nm,'cells':cells}); continue
        name=hit.find('h2').get_text(strip=True)
        cells={}
        for dt,dd in zip(hit.find('dl').find_all('dt'),hit.find('dl').find_all('dd')):
            ps=parts(dd)
            if dt.get_text(strip=True)=='Damage': ps[0]['t']='1'+ps[0]['t']; ps=[{'t':' '.join(x['t'] for x in ps).replace('  ',' ').replace('1 d','1d'),'l':False}] if False else ps
            cells[dt.get_text(strip=True)]=ps
        out.append({'name':name,'cells':cells})
    return out

def build(cid):
    ch=J(f'character/{cid}'); st=ch['stats']; s=soup(f'{D}/character/{cid}/index.html')
    cl=st['classes'][0]; clsid=cl['class']['ref'].split('/')[1]; subid=cl['subclass']['ref'].split('/')[1]
    cls=J(cl['class']['ref']); clsname=cls['name']
    sb=s.select_one('.statblock')
    eyebrow=s.select_one('header p').get_text(strip=True)
    facts=sb.find_all('dl',class_='facts')
    vit=[[facts[1].find_all('dt')[i].get_text(),facts[1].find_all('dd')[i].get_text()] for i in range(6)]
    short={'Proficiency Bonus':'Proficiency'}
    vitals=[{'k':short.get(k,k),'v':v} for k,v in vit]
    # skills
    sk={}
    for li in sb.select('.character-skills li'):
        bonus=li.select_one('.character-skills__bonus').get_text(strip=True)
        mk=li.select_one('.character-skills__mark'); mark=mk.get_text(strip=True).strip('()') if mk else ''
        name=li.get_text(' ',strip=True).split(' '+bonus)[0] if False else re.sub(r'\s*[+−-]\d+.*$','',li.get_text(' ',strip=True))
        sk[name]=(bonus,mark)
    abil=[]
    for box in sb.select('.ability-strip__box'):
        ab=box.select_one('.ability-strip__ability').get_text(strip=True)
        sv=box.select_one('.ability-strip__save')
        abil.append({'abbr':ab,'score':int(box.select_one('.ability-strip__score').get_text()),'mod':box.select_one('.ability-strip__mod').get_text(strip=True),
          'save':sv.get_text(strip=True).replace('Save','').strip(),'prof':'ability-strip__save--proficient' in sv.get('class',[]),
          'skills':[[n,sk[n][0],sk[n][1]] for n in sorted(sk) if SKILL_AB[n]==ab]})
    # sections
    secs={x.find(['h2','h3']).get_text(strip=True):x for x in sb.select('section.character-section')}
    attacks=[]
    for p in secs['Attacks'].select('p'):
        nm=p.find('em'); name=nm.get_text(strip=True).rstrip('.')
        nm.extract(); attacks.append({'name':name,'parts':parts(p)})
        attacks[-1]['parts'][0]['t']=attacks[-1]['parts'][0]['t'].lstrip()
    equip=[a.get_text(strip=True) for a in secs['Equipment'].select('li')]
    profs=[]
    for dt,dd in zip(secs['Proficiencies'].find_all('dt'),secs['Proficiencies'].find_all('dd')):
        if dt.get_text(strip=True)!='Saving Throws': profs.append({'k':dt.get_text(strip=True),'parts':parts(dd)})
    # spells
    spell=None
    if 'Spellcasting' in secs:
        sec=secs['Spellcasting']; dts=sec.find_all('dt'); dds=sec.find_all('dd')
        info=[(a.get_text(strip=True),b.get_text(' ',strip=True)) for a,b in zip(dts,dds)]
        head=info[0]; slots={}
        for k,v in info:
            if k=='Spell Slots':
                for n,l in re.findall(r'(\d+) at level (\d+)',v): slots[int(l)]=int(n)
        cs=soup(f'{D}/class/{clsid}/index.html')
        rows={}
        for pn in cs.select('[id^=class-spells-][id*=-panel-]'):
            lvl=int(pn['id'].rsplit('-',1)[1])
            for tr in pn.select('tbody tr'):
                tds=tr.find_all('td'); g=tds[1].select_one('.school-glyph')
                rows[tds[0].get_text(strip=True)]=(lvl,{'name':tds[0].get_text(strip=True),'school':g['data-school'],'time':tds[2].get_text(strip=True),'range':tds[3].get_text(strip=True),'tags':''.join(l for l,w in (('C','Concentration'),('R','Ritual'),('M','Material')) if w in tds[4].get_text(' ',strip=True))})
        bylvl={}
        for r in st['spells']:
            nm=J(r['ref'])['name']; lvl,row=rows[nm]; bylvl.setdefault(lvl,[]).append(row)
        tabs=[{'lvl':l,'slots':slots.get(l,0),'rows':sorted(v,key=lambda r:r['name'])} for l,v in sorted(bylvl.items())]
        spell={'cls':head[0],'line':head[1],'tabs':tabs}
    # cards
    def cardsrc(e): 
        hb=e['author']!='publisher'; return hb,e['source']
    def card(r,key,accent,sub=''):
        e=J(r); hb,src=cardsrc(e); return {'accent':accent,'key':key,'name':e['name'],'sub':sub,'text':e['summary'],'homebrew':hb,'source':src}
    stat=[card(st['species']['ref'],'Species','#7a4719'),card(st['background']['ref'],'Background','#5b5a24'),card(cl['subclass']['ref'],'Subclass','#8a3926',clsname+' subclass')]
    feats=[]
    for f in st['feats']:
        e=J(f['ref']); c=card(f['ref'],'Feat','#7a3858')
        cat=e['stats']['category'].replace('-',' ').title()
        so=f['source']; sname=J(so['ref'])['name']
        c['sub']=f"{cat} Feat · "+(f"from {sname}" if 'level' not in so else f"{sname} {so['level']}")
        if f.get('note'): c['name']+=f" ({f['note']})"
        feats.append(c)
    desc=ch['description']
    return {'id':cid,'name':ch['name'],'first':ch['name'].split()[0],'level':cl['level'],'eyebrow':eyebrow,'summary':ch['summary'],'vitals':vitals,'abilities':abil,
      'gear':gear(st['equipped']),'prog':klass(clsid,subid),'spell':spell,'attacks':attacks,'equip':equip,'profs':profs,'stat':stat,'feats':feats,
      'lore':[x.strip() for x in desc.split('\n\n') if x.strip()],'added':ch['meta']['createdAt'],'source':ch['author']}
out={c:build(c) for c in ['seren-lampwright','hroda-stonestack','aldric-marrowquill']}
json.dump(out,open('/tmp/claude-0/s/009054009376/scratchpad/chars.json','w'),ensure_ascii=False,separators=(',',':'))
print(os.path.getsize('/tmp/claude-0/s/009054009376/scratchpad/chars.json'))
for k,v in out.items():
    print(k,v['eyebrow'],[x['v'] for x in v['vitals']],len(v['lore']),v['added'],v['prog']['label'],v['prog']['subName'],v['prog']['overlay'],bool(v['spell']))
