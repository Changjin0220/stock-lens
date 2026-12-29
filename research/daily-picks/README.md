# 매일 추천 1~3위 매수·매도 전략 연구 (2026-12-29)

결과 보고서: https://claude.ai/artifact/1B6wdcKsUmgtfbXAN9vrPm

순서 (이 폴더에서 실행, Python 3 + pandas):
1. `python dl.py` 야후 일봉 15년·60분봉 2년을 cache/에 받음
2. `python run1.py US` / `python run1.py KR` 규칙 4개 × 매매 방식 12개 표 (res_*.csv)
3. `python run2.py` 매일 3종목 계좌 시뮬레이션 (비용·MDD·지수 200일선 필터)
4. `python run3.py` 60분봉으로 다음날 시각별 평균 수익
5. `python run4.py` 모멘텀 한 단계 업그레이드(A-1 52주 고점 10% 이내, A-2 변동성 나누기)
6. `python today2.py` 오늘의 1~3위 (미국 A-1, 한국 A-2)

핵심: 종가 매수 > 다음날 시가 매수, 5~10일 보유 > 당일 매도·짧은 익절/손절. 종목 목록이 현재 기준이라 생존 편향이 있으니 '동일비중 보유' 대비로 판단.
