import json
names={**{k:v['name'] for k,v in json.load(open('../../public/data/universe.json'))['stocks'].items()},**{k:v['name'] for k,v in json.load(open('../../public/data/universe-kr.json'))['stocks'].items()}}
for MKT in ['US','KR']:
    exec(open('port.py').read())
    vol60=r1.rolling(60).std()
    s = mom.where(base&(C>sma200)&(C>=hi252*0.9)) if MKT=='US' else (mom/vol60).where(base&(C>sma200))
    last=C.index[-2] if MKT=='US' else C.index[-1]
    row=s.loc[last].dropna().sort_values(ascending=False).head(5)
    print(MKT,'기준일',last.date(),'후보',s.loc[last].notna().sum())
    for i,(k,v) in enumerate(row.items(),1):
        print(f'  {i}. {k} {names.get(k.split(".")[0],k)} 종가 {C[k].loc[last]:,.2f} 12-1 {mom[k].loc[last]*100:+.0f}% 연변동성 {vol60[k].loc[last]*15.87*100:.0f}% 52주고점대비 {C[k].loc[last]/hi252[k].loc[last]*100-100:+.1f}% 200일선대비 {C[k].loc[last]/sma200[k].loc[last]*100-100:+.0f}%')
