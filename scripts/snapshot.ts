// 매일 시장 브리핑 저장 (GitHub Actions에서 비교 데이터 뒤에 돌림). 지난 날짜 브리핑을 시장 화면에서 다시 보려고.
// public/data/brief-{US|KR}-YYYY-MM.json = { "YYYY-MM-DD": { macro, sectors } }, brief-index.json = { US: [날짜], KR: [날짜] }
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { macro } from '../server/macro';
import { sectors } from '../server/market';
import { krMacro, krSectors } from '../server/kr';
import { chart } from '../server/sources';

const IDX = 'public/data/brief-index.json';
const index: Record<'US' | 'KR', string[]> = existsSync(IDX) ? JSON.parse(readFileSync(IDX, 'utf8')) : { US: [], KR: [] };
const slim = (s: any[]) => s.map((x) => ({ ...x, headlines: (x.headlines ?? []).slice(0, 3) }));

async function save(m: 'US' | 'KR', date: string, body: unknown) {
  const f = `public/data/brief-${m}-${date.slice(0, 7)}.json`;
  const all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  all[date] = body;
  writeFileSync(f, JSON.stringify(all));
  index[m] = [...new Set([...index[m], date])].sort();
  console.log(`${m} ${date} 브리핑 저장`);
}

// 미국: SPY 마지막 일봉 날짜 (미국 동부시간), 장 마감(16:15) 뒤에만
const spy = await chart('SPY', '1mo', '1d');
const usDate = new Date(spy.bars[spy.bars.length - 1].t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const nyNow = new Date().toLocaleString('en-CA', { timeZone: 'America/New_York', hour12: false });
const usClosed = nyNow.slice(0, 10) > usDate || Number(nyNow.slice(12, 14) + nyNow.slice(15, 17)) >= 1615;
if (usClosed) await save('US', usDate, { macro: await macro(), sectors: slim(await sectors()) });
else console.log('미국 장 중이라 저장하지 않아요');

// 한국: 네이버 코스피 일별 시세의 마지막 날짜, 장 마감(15:45 KST) 뒤에만
const kp: any[] = await fetch('https://m.stock.naver.com/api/index/KOSPI/price?pageSize=1&page=1', { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://m.stock.naver.com/' } }).then((r) => r.json());
const krDate = kp[0]?.localTradedAt as string;
const seoul = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Seoul', hour12: false });
const krClosed = seoul.slice(0, 10) > krDate || Number(seoul.slice(12, 14) + seoul.slice(15, 17)) >= 1545;
if (krDate && krClosed) await save('KR', krDate, { macro: await krMacro(), sectors: slim(await krSectors()) });
else console.log('한국 장 중이라 저장하지 않아요');
writeFileSync(IDX, JSON.stringify(index));
