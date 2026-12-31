import json,os,time,urllib.request,concurrent.futures as cf
# 먼저: git show origin/data:universe.json > u_us.json ; git show origin/data:universe-kr.json > u_kr.json
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
u=json.load(open('u_us.json'))['stocks'];k=json.load(open('u_kr.json'))['stocks']
syms=[s.replace('.','-') for s in u]+[s+('.KS' if v.get('exchange','KS')=='KS' else '.KQ') for s,v in k.items()]
def get(sym):
    p=f'cache/d/{sym}.json'
    if os.path.exists(p): return
    for h in ['query1','query2']*3:
        try:
            r=urllib.request.urlopen(urllib.request.Request(f'https://{h}.finance.yahoo.com/v8/finance/chart/{sym}?range=15y&interval=1d',headers={'User-Agent':UA}),timeout=30).read()
            open(p,'wb').write(r); return
        except Exception: time.sleep(3)
    print('fail',sym)
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(get,syms))
