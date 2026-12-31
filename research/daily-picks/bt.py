import json,os,glob,numpy as np,pandas as pd,sys
def load(sym,kind='d'):
    j=json.load(open(f'cache/{kind}/{sym}.json'))['chart']['result'][0]
    if 'timestamp' not in j: return None
    q=j['indicators']['quote'][0]
    tz=j['meta'].get('exchangeTimezoneName','UTC')
    idx=pd.to_datetime(j['timestamp'],unit='s',utc=True).tz_convert(tz)
    df=pd.DataFrame({k:q[k] for k in ['open','high','low','close','volume']},index=idx)
    if kind=='d': df.index=df.index.normalize().tz_localize(None)
    return df.dropna()
us=list(json.load(open('../../public/data/universe.json'))['stocks'].keys())
krd=json.load(open('../../public/data/universe-kr.json'))['stocks']
kr=[s+('.KS' if v.get('exchange','KS')=='KS' else '.KQ') for s,v in krd.items()]
def panel(syms):
    d={s:load(s) for s in syms if os.path.exists(f'cache/d/{s}.json')}
    d={s:v for s,v in d.items() if v is not None and len(v)>260}
    P={k:pd.DataFrame({s:v[k] for s,v in d.items()}).sort_index() for k in ['open','high','low','close','volume']}
    # 거래 없는 날(0거래량) 제거
    return P
