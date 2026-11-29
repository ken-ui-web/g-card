# ホームのクリスマスイベント画像バナー

2026-11-29。内蔵 image_gen で専用の横長背景を1枚生成し、ホームのイベント案内へ採用した。外部APIやCLIは使用していない。

## 保存先

- 生成原本：`design-source/christmas/home-event-banner-bg-v1.png`（2172×724）
- 配信用：`public/images/ui/christmas-event-banner.webp`（2160×720、約399KiB）
- 画面：`src/portal/ChristmasPage.tsx` の `ChristmasBanner`
- 演出：`src/portal/ChristmasBanner.css`

雪の城下町、深緑の空、赤いリボン、白銀の雪結晶と光の軌跡を描いた横長画像を使用する。既存のサンタCPU・限定パック・白銀フレーム画像を画面上で重ね、キャラクターや商品の見た目を維持した。スマートフォンではサンタとタイトルを優先する。文字と開催状態はHTMLで表示し、イベント名の設定と画面サイズに対応する。

外周には白銀と金色の光が巡るアニメーション、周囲には緩やかに強弱が変わる光を付けた。動きを減らす設定では両方停止する。バナー全体がイベントページへのリンクで、画像は装飾扱い・文字は読み上げ可能。通常メニューの下という位置は維持する。公開前は表示せず、開催前・開催中・終了の状態表示は従来どおり。実際のイベント公開設定や報酬は変更しない。

## 生成プロンプト

```text
Use case: stylized-concept. Create ONE premium raster illustration for a Christmas event banner in the Japanese fantasy trading-card game Gカード. Extra-wide panoramic 3:1 landscape composition, richly painted high-quality anime fantasy game key art, cinematic detail, luxurious and exciting. A snowy magical castle town at blue hour, glowing amber cathedral windows and elegant bridges, dark evergreen pine branches, scarlet velvet ribbons, red berries, frosted silver snowflake ornaments and fine warm gold fairy lights at the outer edges. Magical silver and warm gold light trails gently sweep inward from the left and right, tiny snow crystals and jewel-like sparkles. A deep emerald and midnight teal central area with restrained detail for readable live Japanese headline text, attractive atmosphere rather than a blank rectangle. Composition for a responsive web banner: left 25 percent will receive an existing Santa character sprite; center 35 to 75 percent will receive text; far right will receive an existing Christmas booster pack sprite. Keep the central horizontal band usable when cropped to a very wide banner. Festive red, evergreen green, snow white, silver and delicate gold accents, strong warm/cool contrast, polished detailed painterly art coherent with an ornate fantasy card game. The final Santa, pack, text and buttons will be layered in the webpage, so DO NOT draw any characters, people, game cards, card packs, collectible frames, UI panels, buttons, logos, letters, numbers, words or watermarks. No fake screenshot, no flat clipart, no cheap repeating pattern. Fill the entire canvas with one beautiful seamless illustration; no outer margin and no transparency.
```

## 確認

`npm run build` とローカルChromeの確認用データを使用。1366・768・390・320pxで画像読み込み、外周の光が実際に移動すること、周囲の発光、横はみ出し、文字の収まり、動きを減らす設定、イベントページへ進む操作を確認する。公開前・開始前・開催中の切り替えと通常メニュー8個も確認する。
