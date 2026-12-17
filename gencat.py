# カタログを v10 ビルドから書き出す：/tmp/mcp/worker/src/catalog.json
from playwright.sync_api import sync_playwright
import json,os
LANGS=['ja','en','zh-Hans','ko']
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page()
    pg.goto('http://localhost:8766/index.html');pg.wait_for_timeout(3500)
    base=pg.evaluate("()=>({c:__decoCatalog(),a:__decoAnimCatalog()})")
    names={}
    def collect(o,acc):
        if isinstance(o,dict):
            for k,v in o.items():
                if k in('name','note','group','category') and isinstance(v,str):acc.add(v)
                else:collect(v,acc)
        elif isinstance(o,list):
            for v in o:collect(v,acc)
    acc=set();collect(base,acc);acc=sorted(acc)
    tr={}
    for L in LANGS[1:]:
        pg.evaluate("L=>setLang(L)",L);pg.wait_for_timeout(200)
        tr[L]=dict(zip(acc,pg.evaluate("a=>a.map(s=>__decoT(s))",acc)))
    b.close()
CATJ={'ja':{}}
def loc(o):
    if isinstance(o,dict):
        r={}
        for k,v in o.items():
            if k in('name','note','group') and isinstance(v,str) and (k!='group' or any(ord(c)>127 for c in v)):
                r[k]={'ja':v,'en':tr['en'].get(v,v),'zh':tr['zh-Hans'].get(v,v),'ko':tr['ko'].get(v,v)}
            elif k=='category' and isinstance(v,str) and v and any(ord(c)>127 for c in v):
                r[k]=tr['en'].get(v,v)
            else:r[k]=loc(v)
        return r
    if isinstance(o,list):return [loc(v) for v in o]
    return o
c=loc(base['c']);a=loc(base['a'])
out={'version':1,'styles':[x for x in c['styles'] if x.get('id')],'shapes':c['shapes'],'fonts':base['c']['fonts'],'patterns':c['patterns'],'sizes':c['sizes'],'animations':{'in':a['in'],'emphasis':a['emphasis'],'out':a['out']},'animationCategories':a['categories'],'sounds':a['sounds'],'moods':a['moods']}
os.makedirs('/tmp/mcp/worker/src',exist_ok=True)
json.dump(out,open('/tmp/mcp/worker/src/catalog.json','w'),ensure_ascii=False,separators=(',',':'))
print({k:len(v) if isinstance(v,list) else {kk:len(vv) for kk,vv in v.items()} for k,v in out.items() if k!='version'})
print(json.dumps(out['styles'][:2],ensure_ascii=False));print(json.dumps(out['animations']['in'][:2],ensure_ascii=False));print(json.dumps(out['shapes'][13],ensure_ascii=False)[:400])
