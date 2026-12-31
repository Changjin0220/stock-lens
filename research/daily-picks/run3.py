import sys,os
from bt import load
import pandas as pd,numpy as np
for MKT,rns in [('US',['A 모멘텀(12-1개월)','D 당일 급등(1일 상위)','B 신고가 돌파+거래량']),('KR',['D 당일 급등(1일 상위)','B 신고가 돌파+거래량','A 모멘텀(12-1개월)'])]:
    exec(open('port.py').read())
    # 60분봉: 종목별 날짜×시각 종가
    hp={}
    for s in C.columns:
        p=f'cache/h/{s}.json'
        if not os.path.exists(p): continue
        h=load(s,'h')
        if h is None or len(h)==0: continue
        h['date']=h.index.tz_localize(None).normalize(); h['hm']=h.index.strftime('%H:%M')
        hp[s]=h
    for rn in rns:
        rk=rankers[rn].rank(axis=1,ascending=False,method='first')
        rows=[]
        for s,h in hp.items():
            sig_days=rk.index[(rk[s]<=3).values]
            for d0 in sig_days:
                i=C.index.get_loc(d0)
                if i+1>=len(C.index): continue
                d1=C.index[i+1]; c0=C[s].iloc[i]
                g=h[h.date==d1]
                if len(g)==0: continue
                r=(g['close']/c0-1).values; rows.append(dict(zip(['시가']+list(g.hm),[g['open'].iloc[0]/c0-1]+list(r))))
        df=pd.DataFrame(rows)
        cols=['시가']+sorted([c for c in df.columns if c!='시가'])
        m=df[cols].mean()*100; best=(df[cols[1:]].max(axis=1)*100).mean()
        print(f'{MKT} {rn}: 표본 {len(df)}건 / 전일 종가 매수 기준 다음날 시각별 평균 수익(%) [각 시각=그 1시간 봉의 종가]')
        print('   '+'  '.join(f'{k} {v:+.2f}' for k,v in m.items()))
        # 다음날 시가 매수 기준 장중 경로
        oo=df[cols].sub(df['시가'],axis=0)
        print('   (다음날 시가 매수 기준) '+'  '.join(f'{k} {v:+.2f}' for k,v in (oo[cols[1:]].mean()*100).items()))
