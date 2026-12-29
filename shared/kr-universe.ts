// 한국 섹터·테마 묶음. tickers는 6자리 종목코드, keywords는 한국어 뉴스 검색어.
// 섹터 흐름은 ETF 대신 구성 종목 동일가중 수익률로 본다.
import type { Theme } from './universe';

export type KrTheme = Omit<Theme, 'etf'> & { etf: string };

export const KR_THEMES: KrTheme[] = [
  { id: 'kr-semis', name: '반도체', etf: '동일가중', macro: 'growth', keywords: ['반도체 주가', 'HBM'], tickers: ['005930', '000660', '042700', '403870', '240810', '036930', '058470', '039030', '095340', '007660'] },
  { id: 'kr-battery', name: '2차전지', etf: '동일가중', macro: 'growth', keywords: ['2차전지 주가', '배터리 양극재'], tickers: ['373220', '006400', '051910', '003670', '247540', '086520', '066970', '005490', '096770'] },
  { id: 'kr-ship', name: '조선', etf: '동일가중', macro: 'cyclical', keywords: ['조선주', '조선 수주'], tickers: ['329180', '009540', '042660', '010140', '077970', '082740'] },
  { id: 'kr-defense', name: '방산·항공우주', etf: '동일가중', macro: 'defensive', keywords: ['방산주', 'K방산 수출'], tickers: ['012450', '079550', '064350', '047810', '272210', '103140'] },
  { id: 'kr-nuclear', name: '원전', etf: '동일가중', macro: 'cyclical', keywords: ['원전주', '원전 수출'], tickers: ['034020', '052690', '051600', '015760', '083650', '105840'] },
  { id: 'kr-power', name: '전력기기·전선', etf: '동일가중', macro: 'cyclical', keywords: ['전력기기 주가', '변압기 수출'], tickers: ['267260', '298040', '010120', '006260', '001440', '103590', '062040'] },
  { id: 'kr-bio', name: '바이오·제약', etf: '동일가중', macro: 'growth', keywords: ['바이오주', '제약 기술수출'], tickers: ['207940', '068270', '196170', '000100', '128940', '326030', '028300', '141080', '145020'] },
  { id: 'kr-auto', name: '자동차·부품', etf: '동일가중', macro: 'cyclical', keywords: ['자동차주', '현대차 기아 판매'], tickers: ['005380', '000270', '012330', '161390', '204320', '018880'] },
  { id: 'kr-finance', name: '금융·밸류업', etf: '동일가중', macro: 'rate', keywords: ['금융주 밸류업', '은행주'], tickers: ['105560', '055550', '086790', '316140', '138040', '032830', '000810', '006800', '039490', '071050'] },
  { id: 'kr-internet', name: '인터넷·게임', etf: '동일가중', macro: 'growth', keywords: ['네이버 카카오 주가', '게임주'], tickers: ['035420', '035720', '323410', '259960', '036570', '251270', '293490', '263750'] },
  { id: 'kr-consumer', name: '화장품·K푸드', etf: '동일가중', macro: 'defensive', keywords: ['화장품주', 'K푸드 수출'], tickers: ['090430', '051900', '192820', '161890', '278470', '003230', '097950', '271560', '004370'] },
  { id: 'kr-ent', name: '엔터·미디어', etf: '동일가중', macro: 'growth', keywords: ['엔터주', 'K팝 음반'], tickers: ['352820', '041510', '035900', '122870', '253450'] },
  { id: 'kr-robot', name: '로봇', etf: '동일가중', macro: 'growth', keywords: ['로봇주', '휴머노이드 로봇'], tickers: ['277810', '454910', '108490', '090360', '056080'] },
  { id: 'kr-telecom', name: '통신', etf: '동일가중', macro: 'defensive', keywords: ['통신주'], tickers: ['017670', '030200', '032640'] },
];

export const KR_TICKERS = [...new Set(KR_THEMES.flatMap((t) => t.tickers))];
export const isKr = (s: string) => /^\d{5}[0-9A-Z]$/.test(s);
export const krThemesOf = (code: string) => KR_THEMES.filter((t) => t.tickers.includes(code));
