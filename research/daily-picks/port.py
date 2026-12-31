import sys; sys.path.insert(0,'.')
exec(open('run1.py').read().split('# 진입/청산')[0].replace("mkt=sys.argv[1]","mkt=MKT"))
