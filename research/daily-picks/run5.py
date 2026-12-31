import sys,json,numpy as np,pandas as pd
sys.path.insert(0,'.')
from bt import load,panel
u=json.load(open('u_us.json'))['stocks'];k=json.load(open('u_kr.json'))['stocks']
for MKT in ['US','KR']:
    if MKT=='US': syms=[s.replace('.','-') for s in u]; meta={s.replace('.','-'):v for s,v in u.items()}
    else: syms=[s+('.KS' if v.get('exchange','KS')=='KS' else '.KQ') for s,v in k.items()]; meta={s+('.KS' if v.get('exchange','KS')=='KS' else '.KQ'):v for s,v in k.items()}
    P=panel(syms); O,H,L,C,V=[P[x] for x in ['open','high','low','close','volume']]
    C=C.where(V>0); cost={'US':0.0025,'KR':0.0035}[MKT]
    r1=C.pct_change(fill_method=None); dr=r1
    sma200=C.rolling(200).mean(); hi252=H.rolling(252).max(); hi20=C.rolling(20).max()
    vr=V/V.rolling(50).mean(); mom=C.shift(21)/C.shift(252)-1; vol60=r1.rolling(60).std()
    liq=(C*V).rolling(20).mean()
    base=C.notna()&sma200.notna()&(liq>liq.median(axis=1).values[:,None]*0.05)
    ind=pd.Series({s:(meta[s].get('industry') or meta[s].get('sector') or s) for s in C.columns})
    bench={'US':'QQQ','KR':'069500.KS'}[MKT]; bc=load(bench)['close']
    regime=(bc>bc.rolling(200).mean()).reindex(C.index).ffill().fillna(False).astype(bool)
    def picks(sig,cap=False,n=3):
        rk=sig.rank(axis=1,ascending=False,method='first')
        if not cap: return rk<=n
        out=pd.DataFrame(False,index=sig.index,columns=sig.columns)
        cand=rk.where(rk<=15)
        for d,row in cand.iterrows():
            seen=set();c=0
            for s in row.dropna().sort_values().index:
                if ind[s] in seen: continue
                seen.add(ind[s]); out.at[d,s]=True; c+=1
                if c==n: break
        return out
    def sim(pick,hold=10,filt=None,n=3):
        if filt is not None: pick=pick&filt.values[:,None]
        w=sum(pick.shift(j).fillna(False).astype(float) for j in range(1,hold+1))/(n*hold)
        return (w*dr).sum(axis=1)-pick.astype(float).sum(axis=1)/(n*hold)*cost
    def met(x):
        eq=(1+x).cumprod(); return eq.iloc[-1]**(252/len(x))-1,(eq/eq.cummax()-1).min(),x.mean()/x.std()*15.87
    ew=dr.where(base).mean(axis=1).fillna(0)
    def rep(name,r):
        s=f'{MKT} {name:34s}'
        for lo,hi in [('2012','2020'),('2021','2026')]:
            c,m,sh=met(r.loc[lo:hi]); s+=f' | {lo[:4]}~ 연{c*100:5.1f}% MDD{m*100:6.1f}% 샤프{sh:5.2f}'
        # 2년 창 동일비중 대비 승률
        ex=(r-ew); yrs=ex.groupby(ex.index.year).sum()
        s+=f' | 해마다 EW 이긴 해 {int((yrs>0).sum())}/{len(yrs)}'
        print(s); return yrs
    print(MKT,'종목수',C.shape[1])
    rep(f'{bench} 보유',bc.pct_change().reindex(C.index).fillna(0)); rep('동일비중 보유',ew)
    parent = mom.where(base&(C>sma200)&(C>=hi252*0.9)) if MKT=='US' else (mom/vol60).where(base&(C>sma200))
    pname='A-1' if MKT=='US' else 'A-2'
    pk=picks(parent); y=rep(f'{pname} 부모 (3종목 10일)',sim(pk))
    print('   부모 연도별 EW 대비 초과(%):',' '.join(f'{a}:{b*100:+.0f}' for a,b in y.items()))
    r=sim(pk); ex=r-ew
    print('   지수 200일선 위/아래일 때 일평균 초과(bp):',f'{ex[regime].mean()*1e4:+.1f} / {ex[~regime].mean()*1e4:+.1f}')
    rep(f'{pname}+같은 업종 1개 제한',sim(picks(parent,cap=True)))
    rep(f'{pname}+지수 200일선 아래 쉼',sim(pk,filt=regime))
    rep(f'{pname} 5종목',sim(picks(parent,n=5),n=5))
    rep(f'{pname} 10종목',sim(picks(parent,n=10),n=10))
