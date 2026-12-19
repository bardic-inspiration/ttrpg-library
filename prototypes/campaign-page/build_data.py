import json,re,glob,os,sys
root=sys.argv[1]; out=sys.argv[2]
C=root+'/content/dnd-5e-2024'
camp=json.load(open(C+'/campaign/chains-of-kharaxis.json'))
s=camp['stats']
def load(ref):
    p=f'{C}/{ref}.json'
    return json.load(open(p)) if os.path.exists(p) else None
names={}
allt=json.dumps(camp)
for ref in set(re.findall(r'\{ref:([a-z-]+/[a-z0-9-]+)\}',allt))|{'variant-rule/3d6-hex-crawl'}:
    d=load(ref); names[ref]=d['name'] if d else ref.split('/')[1].replace('-',' ').title()
mods=[]
for a in s['arcs']:
    for m in a['modules']:
        d=load(m['ref']); ms=d['stats']; t=json.dumps(ms)
        names[m['ref']]=d['name']
        mods.append({'ref':m['ref'],'name':d['name'],'summary':d['summary'],'levels':ms['levels'],'length':ms['length'],
          'sections':[p['title'] for p in ms['parts'] if p.get('title')],
          'maps':sorted(set(re.findall(r'map/[a-z0-9-]+',t)))})
maps={}
for f in glob.glob(C+'/map/*.json'):
    d=json.load(open(f)); ms=d['stats']; ref='map/'+d['id']
    svg=open(f"{root}/assets/images/dnd-5e-2024/map/{d['id']}.svg").read()
    svg=re.sub(r'<title>.*?</title>','',svg)
    maps[ref]={'name':d['name'],'summary':d['summary'],'scale':ms['scale'],'within':(ms.get('within') or {}).get('ref'),
               'hexTerrain':ms.get('hexTerrain'),'svg':svg}
    names[ref]=d['name']
# keep only maps in this campaign's tree
keep=set()
def walk(r):
    keep.add(r)
    for k,v in maps.items():
        if v['within']==r: walk(k)
for w in s['worlds']: walk(w['ref'])
maps={k:v for k,v in maps.items() if k in keep}
vr=load('variant-rule/3d6-hex-crawl')
combos=[l for l in vr['stats']['sections'][2]['text'].split('\n') if l.startswith('| ') and not l.startswith('| Tier') ]
json.dump({'camp':camp,'mods':mods,'maps':maps,'names':names,'combos':combos},open(out,'w'),ensure_ascii=False)
print(len(mods),len(maps),len(names))
