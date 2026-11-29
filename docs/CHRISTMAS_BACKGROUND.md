# クリスマスイベント背景（2026-11-29）

内蔵 image_gen（built-in モード）で、雪に包まれた幻想的な街並みとクリスマスツリー、赤いリボン、暖かなイルミネーションを描いた背景を新規生成した。

## 保存先

- 生成原本：`design-source/christmas/event-background.png`
- アプリ用：`public/images/bg/christmas-event.webp`（1672×941、480,834 bytes）
- 組み込み：`src/portal/ChristmasPage.tsx`、`src/portal/ChristmasFestival.css`

原本を保持してWebPに圧縮。背景はイベントページでのみ読み込み、スクロール中も画面に固定する。装飾画像として空の代替テキストと aria-hidden を指定し、操作を妨げない。従来のCSS製ガーランド・オーナメント・SVGヒイラギを外し、風景が見える余白と半透明のパネルに変更。雪のアニメーションと「動きを減らす」設定への対応は維持する。

カード、フレーム、ミッション、購入処理、開催期間や公開状態などのデータ・設定は変更しない。

## 確認

`npm run build` が完了。確認用APIを使ったローカルChromeで1366px・768px・390px幅を確認し、背景・紹介画像の読み込み、横方向にはみ出さないこと、ページ内リンク、動きを減らす設定で雪が停止すること、JavaScriptエラーがないことを確認した。スマートフォンではツリーと灯りが見えるよう、背景の表示位置を左側へ調整。学校アカウントの実データは変更していない。

## 生成プロンプト

```text
Create one premium full-bleed landscape 16:9 background illustration for a Japanese fantasy collectible card game's Christmas event page. A breathtaking snow-covered magical academy town square at blue hour, viewed from a slightly elevated eye level looking down a grand cobblestone avenue toward an ornate fantasy guild palace. Tall decorated Christmas trees frame both edges, layered evergreen garlands with luxurious red ribbons, silver and gold ornaments, hundreds of warm tiny golden fairy lights and welcoming illuminated windows. Rich ruby red, deep evergreen, frosty silver-white snow, midnight teal sky. Snow gently floating in the air, realistic crystalline details, luminous subtle reflections on the stone path, cinematic atmospheric perspective and exquisite hand-painted high-end anime game environment art, elegant and immersive, not cartoony clipart. Strong depth, beautifully detailed architecture and natural fir branches, high quality materials, no flat vector shapes. Keep the central avenue and central sky visually calmer and darker so interface text can be laid over them, while the beautifully lit trees and architecture remain visible at the sides. A narrow mobile center crop should still show the palace, snow, and some decorated tree branches. No people, no text, no letters, no logos, no interface, no cards, no packaging, no border. Output a finished scenic background, not a webpage mockup.
```
