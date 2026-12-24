# 津田の宿 C棟 3D

ブラウザで見る、宿の3Dモデルです。寸法は写真からの推定で、図面ではありません。

- 公開ページ: https://nakakun1923.github.io/tsuda-3d/
- `house.js`（形）・`walk.js`（歩くときの当たり判定と人）・`app.js`（表示と操作）・`shell.html`（画面）を直したら `node build.mjs` で `index.html` を作り直します。
- 他のページに置くときは iframe で読み込めます。`#terrace` `#living` `#f1` などを付けると、その視点から始まります。
- `?lang=en` を付けると英語で表示します（例: `?lang=en#terrace`）。文言の対訳は `shell.html` にあります。
