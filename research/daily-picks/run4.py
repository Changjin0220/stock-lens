for MKT in ['US','KR']:
    exec(open('port.py').read())
    import textwrap; exec(textwrap.dedent(open('run2.py').read().split("    bret=")[0].split("exec(open('port.py').read())\n")[1]))
    vol60=r1.rolling(60).std()
    variants={
     'A 모멘텀': rankers['A 모멘텀(12-1개월)'],
     "A-1 모멘텀+52주고점 10% 이내": mom.where(base&(C>sma200)&(C>=hi252*0.9)),
     "A-2 모멘텀÷변동성": (mom/vol60).where(base&(C>sma200)),
    }
    ew=dr.where(base).mean(axis=1).fillna(0); rep('동일비중 보유',ew)
    for k,v in variants.items():
        for h in [5,10]: rep(f'{k} 종가매수 {h}일',sim(v,h))
