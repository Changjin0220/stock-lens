import json,sys,os,time,urllib.request
os.makedirs('cache/d',exist_ok=True); os.makedirs('cache/h',exist_ok=True)
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
us=list(json.load(open('../../public/data/universe.json'))['stocks'].keys())
krd=json.load(open('../../public/data/universe-kr.json'))['stocks']
kr=[s+('.KS' if v.get('exchange','KS')=='KS' else '.KQ') for s,v in krd.items()]
syms=us+kr+['QQQ','SPY','069500.KS','^VIX']
def get(sym,rng,iv,out):
    p=f'cache/{out}/{sym}.json'
    if os.path.exists(p): return
    for h in ['query1','query2']*3:
        try:
            r=urllib.request.urlopen(urllib.request.Request(f'https://{h}.finance.yahoo.com/v8/finance/chart/{sym}?range={rng}&interval={iv}',headers={'User-Agent':UA}),timeout=30).read()
            open(p,'wb').write(r); return
        except Exception as e: time.sleep(2)
    print('fail',sym,out)
for s in syms:
    get(s,'15y','1d','d'); get(s,'730d','60m','h'); time.sleep(0.3)
print(len(us),len(kr))
