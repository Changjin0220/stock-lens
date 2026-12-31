// 이번 주 경제지표 시장 예상치(Forex Factory 주간 피드)를 받아 public/data/econ-ff.json에 쌓는다.
// 피드는 이번 주 것만 주므로 매일 받아 지난 주 기록과 합친다. 120일 지난 것은 지운다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ffLocalDate, type FfEvent } from '../shared/econ';

const OUT = 'public/data/econ-ff.json';
const r = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.xml', { headers: { 'User-Agent': 'Mozilla/5.0 stock-lens' } });
const xml = r.ok ? await r.text() : '';
const tag = (s: string, t: string) => (s.match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`))?.[1] ?? '').trim();
const fresh: FfEvent[] = [...xml.matchAll(/<event>([\s\S]*?)<\/event>/g)].map(([, e]) => {
  const country = tag(e, 'country'), time = tag(e, 'time');
  return { date: ffLocalDate(tag(e, 'date'), time, country), time, country, title: tag(e, 'title'), impact: tag(e, 'impact'), forecast: tag(e, 'forecast'), previous: tag(e, 'previous') };
}).filter((e) => e.country === 'USD' && e.impact !== 'Holiday');
const old: FfEvent[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).events ?? [] : [];
const key = (e: FfEvent) => `${e.date}|${e.title}`;
const map = new Map(old.map((e) => [key(e), e]));
fresh.forEach((e) => map.set(key(e), e));
const since = new Date(Date.now() - 120 * 86400e3).toISOString().slice(0, 10);
const events = [...map.values()].filter((e) => e.date >= since).sort((a, b) => a.date.localeCompare(b.date));
writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), events }));
console.log(`econ-ff: 이번 주 ${fresh.length}건${r.ok ? '' : ` (피드 응답 ${r.status})`}, 누적 ${events.length}건`);
