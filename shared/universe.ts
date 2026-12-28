// 섹터·테마 묶음. etf는 섹터 흐름 비교용, keywords는 뉴스 검색어, tickers는 동종업계 비교 대상.
export type Theme = { id: string; name: string; etf: string; keywords: string[]; tickers: string[]; macro: 'growth' | 'cyclical' | 'defensive' | 'rate' | 'commodity' };

export const THEMES: Theme[] = [
  { id: 'semis', name: 'AI 반도체', etf: 'SMH', macro: 'growth', keywords: ['semiconductor stocks', 'AI chips'], tickers: ['NVDA', 'AVGO', 'AMD', 'MU', 'QCOM', 'TXN', 'INTC', 'ADI', 'MRVL', 'AMAT', 'LRCX', 'KLAC', 'MPWR', 'ON', 'ALAB', 'CRDO'] },
  { id: 'software', name: '소프트웨어·클라우드', etf: 'IGV', macro: 'growth', keywords: ['software stocks', 'cloud computing stocks'], tickers: ['MSFT', 'ORCL', 'CRM', 'NOW', 'ADBE', 'INTU', 'PLTR', 'PANW', 'CRWD', 'SNOW', 'DDOG', 'WDAY', 'ZS', 'NET', 'MDB', 'TEAM'] },
  { id: 'bigtech', name: '빅테크·인터넷', etf: 'XLC', macro: 'growth', keywords: ['big tech stocks', 'internet stocks'], tickers: ['AAPL', 'GOOGL', 'META', 'AMZN', 'NFLX', 'UBER', 'BKNG', 'ABNB', 'DASH', 'EBAY'] },
  { id: 'aipower', name: 'AI 인프라·전력', etf: 'GRID', macro: 'cyclical', keywords: ['data center power stocks', 'AI infrastructure stocks'], tickers: ['VRT', 'ETN', 'GEV', 'PWR', 'ANET', 'DELL', 'SMCI', 'CEG', 'VST', 'NRG', 'TLN'] },
  { id: 'nuclear', name: '원자력·우라늄', etf: 'NLR', macro: 'cyclical', keywords: ['nuclear energy stocks', 'uranium stocks'], tickers: ['CEG', 'VST', 'OKLO', 'SMR', 'LEU', 'BWXT', 'TLN'] },
  { id: 'defense', name: '방산·우주', etf: 'ITA', macro: 'defensive', keywords: ['defense stocks', 'space stocks'], tickers: ['LMT', 'RTX', 'NOC', 'GD', 'LHX', 'HII', 'KTOS', 'AVAV', 'RKLB', 'TDG'] },
  { id: 'quantum', name: '양자컴퓨팅', etf: 'QTUM', macro: 'growth', keywords: ['quantum computing stocks'], tickers: ['IONQ', 'RGTI', 'QBTS', 'QUBT', 'IBM', 'HON'] },
  { id: 'robotics', name: '로봇·자율주행', etf: 'BOTZ', macro: 'growth', keywords: ['robotics stocks', 'autonomous driving stocks'], tickers: ['TSLA', 'ISRG', 'TER', 'ROK', 'ZBRA', 'SYM', 'PATH'] },
  { id: 'health', name: '헬스케어·제약', etf: 'XLV', macro: 'defensive', keywords: ['pharma stocks', 'healthcare stocks'], tickers: ['LLY', 'UNH', 'JNJ', 'ABBV', 'MRK', 'PFE', 'AMGN', 'GILD', 'ISRG', 'TMO', 'ABT'] },
  { id: 'biotech', name: '바이오·비만치료제', etf: 'XBI', macro: 'growth', keywords: ['biotech stocks', 'GLP-1 obesity drug stocks'], tickers: ['VRTX', 'REGN', 'LLY', 'AMGN', 'GILD', 'BIIB', 'ALNY', 'VKTX', 'MRNA'] },
  { id: 'banks', name: '금융·은행', etf: 'XLF', macro: 'rate', keywords: ['bank stocks', 'financial stocks'], tickers: ['JPM', 'BAC', 'WFC', 'C', 'GS', 'MS', 'SCHW', 'BLK', 'AXP', 'PNC'] },
  { id: 'fintech', name: '핀테크·결제', etf: 'FINX', macro: 'growth', keywords: ['fintech stocks', 'payments stocks'], tickers: ['V', 'MA', 'PYPL', 'XYZ', 'HOOD', 'SOFI', 'AFRM', 'FI', 'TOST'] },
  { id: 'crypto', name: '암호화폐 관련주', etf: 'BITQ', macro: 'growth', keywords: ['bitcoin stocks', 'crypto stocks'], tickers: ['COIN', 'MSTR', 'HOOD', 'MARA', 'RIOT', 'CLSK'] },
  { id: 'energy', name: '에너지·석유', etf: 'XLE', macro: 'commodity', keywords: ['oil stocks', 'energy stocks'], tickers: ['XOM', 'CVX', 'COP', 'EOG', 'OXY', 'SLB', 'PSX', 'MPC', 'VLO', 'HAL'] },
  { id: 'clean', name: '태양광·클린에너지', etf: 'ICLN', macro: 'rate', keywords: ['solar stocks', 'clean energy stocks'], tickers: ['FSLR', 'NEE', 'ENPH', 'SEDG', 'RUN', 'BE', 'ARRY'] },
  { id: 'consumer', name: '소비재·리테일', etf: 'XLY', macro: 'cyclical', keywords: ['retail stocks', 'consumer stocks'], tickers: ['WMT', 'COST', 'HD', 'LOW', 'TGT', 'NKE', 'SBUX', 'MCD', 'TJX', 'LULU'] },
  { id: 'staples', name: '필수소비재', etf: 'XLP', macro: 'defensive', keywords: ['consumer staples stocks'], tickers: ['PG', 'KO', 'PEP', 'PM', 'MO', 'CL', 'MDLZ', 'KMB', 'GIS'] },
  { id: 'industrial', name: '산업재·인프라', etf: 'XLI', macro: 'cyclical', keywords: ['industrial stocks', 'infrastructure stocks'], tickers: ['CAT', 'DE', 'GE', 'HON', 'UNP', 'UPS', 'BA', 'MMM', 'URI', 'EMR'] },
  { id: 'materials', name: '소재·금광', etf: 'XLB', macro: 'commodity', keywords: ['gold mining stocks', 'copper stocks'], tickers: ['LIN', 'FCX', 'NEM', 'SCCO', 'NUE', 'AEM', 'APD', 'STLD'] },
  { id: 'reit', name: '리츠·데이터센터 리츠', etf: 'XLRE', macro: 'rate', keywords: ['REIT stocks', 'data center REIT'], tickers: ['PLD', 'AMT', 'EQIX', 'DLR', 'O', 'SPG', 'WELL', 'PSA'] },
  { id: 'telecom', name: '통신·미디어', etf: 'VOX', macro: 'defensive', keywords: ['telecom stocks', 'media stocks'], tickers: ['TMUS', 'VZ', 'T', 'DIS', 'CMCSA', 'CHTR', 'WBD'] },
];

export const ALL_TICKERS = [...new Set(THEMES.flatMap((t) => t.tickers))];
export const themesOf = (sym: string) => THEMES.filter((t) => t.tickers.includes(sym.toUpperCase()));
