import sys
for MKT in ['US','KR']:
    exec(open('port.py').read())
    bench={'US':'QQQ','KR':'069500.KS'}[MKT]
    from bt import load
    bc=load(bench)['close']; b200=bc.rolling(200).mean()
    regime=(bc>b200).reindex(C.index).ffill()
    dr=C.pct_change(fill_method=None)          # 종가→종가 일간 수익
    gap=O/C.shift(1)-1                         # 전일 종가→당일 시가
    def sim(sig,hold,filt=None):
        rk=sig.rank(axis=1,ascending=False,method='first')
        pick=(rk<=3)
        if filt is not None: pick=pick&filt.values[:,None]
        # 보유 비중: 신호일 종가에 매수, hold일 뒤 종가에 매도. 매일 1/hold 자본을 3종목에 나눔
        w=sum(pick.shift(k).fillna(False).astype(float) for k in range(1,hold+1))/(3*hold)
        gross=(w*dr).sum(axis=1)
        turn=(pick.astype(float).sum(axis=1)/(3*hold))  # 매일 새로 사는 비중 = 파는 비중
        net=gross-turn*cost
        return net
    def overnight(sig,filt=None):
        rk=sig.rank(axis=1,ascending=False,method='first'); pick=(rk<=3)
        if filt is not None: pick=pick&filt.values[:,None]
        g=(pick.shift(1).fillna(False)*gap).sum(axis=1)/3
        return g-pick.shift(1).fillna(False).sum(axis=1)/3*cost
    def rep(name,r):
        for lo,hi in [('2012','2020'),('2021','2026')]:
            x=r.loc[lo:hi]; eq=(1+x).cumprod(); cagr=eq.iloc[-1]**(252/len(x))-1; mdd=(eq/eq.cummax()-1).min()
            print(f'{MKT} {name:38s} {lo}~{hi}: 연 {cagr*100:6.1f}%  MDD {mdd*100:6.1f}%  샤프 {x.mean()/x.std()*15.87:4.2f}')
    bret=bc.pct_change().reindex(C.index)
    rep(f'벤치 {bench} 보유',bret.fillna(0))
    ew=dr.where(base).mean(axis=1).fillna(0); rep('188/99종목 동일비중 보유',ew)
    for rn,h in [('A 모멘텀(12-1개월)',5),('A 모멘텀(12-1개월)',10),('B 신고가 돌파+거래량',5),('B 신고가 돌파+거래량',10),('D 당일 급등(1일 상위)',5)]:
        rep(f'{rn[:12]} 종가매수 {h}일',sim(rankers[rn],h))
        rep(f'{rn[:12]} 종가매수 {h}일+지수200일선',sim(rankers[rn],h,regime))
    rep('D 당일급등 종가매수→다음날 시가매도',overnight(rankers['D 당일 급등(1일 상위)']))
    rep('B 신고가 종가매수→다음날 시가매도',overnight(rankers['B 신고가 돌파+거래량']))
