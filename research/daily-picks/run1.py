import sys; sys.path.insert(0,'.')
from bt import *
mkt=sys.argv[1]
P=panel(us if mkt=='US' else kr)
O,H,L,C,V=[P[k] for k in ['open','high','low','close','volume']]
C=C.where(V>0); O=O.where(V>0)
cost={'US':0.0025,'KR':0.0035}[mkt]
r1=C.pct_change(fill_method=None)
sma200=C.rolling(200).mean(); sma50=C.rolling(50).mean()
hi252=H.rolling(252).max(); hi20=C.rolling(20).max()
vr=V/V.rolling(50).mean()
mom=C.shift(21)/C.shift(252)-1
r3=C/C.shift(3)-1
# RSI2
d=C.diff(); up=d.clip(lower=0).ewm(alpha=.5).mean(); dn=(-d.clip(upper=0)).ewm(alpha=.5).mean(); rsi2=100-100/(1+up/dn)
liq=(C*V).rolling(20).mean()
base=C.notna()&sma200.notna()&(liq>liq.median(axis=1).values[:,None]*0.05)
rankers={
 'A 모멘텀(12-1개월)': mom.where(base&(C>sma200)),
 'B 신고가 돌파+거래량': vr.where(base&(C>=hi20)&(C>=hi252*0.95)&(vr>1.5)),
 'C 상승추세 눌림(3일 급락)': (-r3).where(base&(C>sma200)&(rsi2<10)),
 'D 당일 급등(1일 상위)': r1.where(base),
}
# 진입/청산 수익 행렬 (신호일 t 기준)
O1,C1,H1,L1=O.shift(-1),C.shift(-1),H.shift(-1),L.shift(-1)
exits={
 '종가매수→다음날 시가': O1/C-1,
 '종가매수→다음날 종가': C1/C-1,
 '종가매수→3일 뒤 종가': C.shift(-3)/C-1,
 '종가매수→5일 뒤 종가': C.shift(-5)/C-1,
 '종가매수→10일 뒤 종가': C.shift(-10)/C-1,
 '다음날 시가매수→당일 종가': C1/O1-1,
 '다음날 시가매수→3일 보유 종가': C.shift(-3)/O1-1,
 '다음날 시가매수→5일 보유 종가': C.shift(-5)/O1-1,
}
def tpsl(entry_open,tp,sl,maxd=5):
    # 진입가: 다음날 시가(entry_open) 또는 당일 종가. 이후 일봉 고저로 익절/손절, 같은 날 둘 다면 손절로 봄
    ent=O1 if entry_open else C
    res=pd.DataFrame(np.nan,index=C.index,columns=C.columns); done=pd.DataFrame(False,index=C.index,columns=C.columns)
    for k in range(1,maxd+1):
        h,l,c=H.shift(-k),L.shift(-k),C.shift(-k)
        if entry_open and k==1: pass
        hitsl=(l<=ent*(1-sl))&~done; hittp=(h>=ent*(1+tp))&~done&~hitsl
        res=res.mask(hitsl,-sl); res=res.mask(hittp,tp); done=done|hitsl|hittp
        if k==maxd: res=res.mask(~done&c.notna(),c/ent-1)
    # 갭으로 손절선 아래 시가 시작은 시가로 체결
    return res
for tp,sl in [(0.03,0.03),(0.05,0.03),(0.08,0.04),(0.05,0.05)]:
    exits[f'다음날 시가매수→익절{int(tp*100)}%/손절{int(sl*100)}% (최대5일)']=tpsl(True,tp,sl)
def stats(sig,ret,lo,hi):
    rk=sig.loc[lo:hi].rank(axis=1,ascending=False,method='first')
    rr=ret.loc[lo:hi]
    out={}
    for n in [1,2,3]:
        pick=rr.where(rk==n).stack()
        out[n]=pick.mean()
    pick3=rr.where(rk<=3)
    allm=rr.where(base.loc[lo:hi]).mean(axis=1)  # 같은 날 전체 종목 평균 (비교 기준)
    day=pick3.mean(axis=1).dropna()
    ex=(day-allm.reindex(day.index))
    t=ex.mean()/ex.std()*np.sqrt(len(ex)) if len(ex)>2 else np.nan
    pk=pick3.stack().dropna(); win=(pk>cost).mean()
    return out,day.mean(),allm.reindex(day.index).mean(),t,win,len(day)
rows=[]
for rn,sig in rankers.items():
    for en,ret in exits.items():
        for per,(lo,hi) in {'학습 2012~2020':('2012','2020'),'검증 2021~2026':('2021','2026')}.items():
            o,m,b,t,w,nd=stats(sig,ret,lo,hi)
            rows.append(dict(규칙=rn,매매=en,기간=per,일수=nd,**{f'{k}위':o[k] for k in o},top3평균=m,전체평균=b,초과=m-b,t=t,비용후=m-cost,승률=w))
df=pd.DataFrame(rows)
df.to_csv(f'res_{mkt}.csv',index=False)
pd.set_option('display.width',250); pd.set_option('display.max_rows',500)
f=lambda x:f'{x*100:.2f}'
show=df.copy()
for k in ['1위','2위','3위','top3평균','전체평균','초과','비용후']: show[k]=show[k].map(f)
show['승률']=show['승률'].map(lambda x:f'{x*100:.0f}'); show['t']=show['t'].map(lambda x:f'{x:.1f}')
print(show.to_string(index=False))
