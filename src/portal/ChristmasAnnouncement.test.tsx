import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChristmasLoginTeaser, HomeAnnouncement } from './ChristmasAnnouncement';
import { announcementStatus } from './announcementStatus';

afterEach(() => vi.unstubAllGlobals());

it('予告は許可された3テーマと黒い3枚だけで、実カードの名前・効果・画像を含めない', () => {
  vi.stubGlobal('localStorage',{getItem:()=>null});
  const html=renderToStaticMarkup(<ChristmasLoginTeaser text="学校の記録とカードを準備中" event={null} />);
  expect(html).toContain('12月11日（金）スタート');
  expect(renderToStaticMarkup(<HomeAnnouncement event={null} />)).toContain('12月11日（金）スタート');
  expect(html).toContain('サンタCPU');expect(html).toContain('限定フレーム');expect(html).toContain('イベント限定パック');
  expect((html.match(/class="announcement-secret-card"/g)??[]).length).toBe(3);
  for(const secret of ['サンタアッパー','スノーブレード','聖夜のプレゼント','images/cards/','images/card-tips/','50ダメージ','HP10','合成','3パック目','SSR','#/christmas'])expect(html).not.toContain(secret);
});

it('公開操作をする前は日付が来てもイベントへの案内を出さず、公開後は状態を更新する', () => {
  const now=Date.parse('2026-12-15T12:00:00+09:00');
  const event={published:false,startAt:'2026-12-01T00:00:00+09:00',endAt:'2026-12-25T23:59:59+09:00'};
  expect(announcementStatus(event,now)).toMatchObject({label:'12月11日（金）スタート',canOpenEvent:false});
  expect(announcementStatus({...event,published:true},now)).toMatchObject({label:'開催中',canOpenEvent:true});
  const scheduled = {...event, published:true, startAt:'2026-12-10T15:00:00Z'};
  expect(announcementStatus(scheduled,Date.parse('2026-12-10T00:00:00+09:00'))).toMatchObject({label:'12月11日（金）スタート',canOpenEvent:true});
  expect(announcementStatus({...event,published:true},Date.parse('2026-12-26T00:00:00+09:00')).label).toBe('開催終了');
});
