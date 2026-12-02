# アカペラ人生スロット

同期のアカペラー10,000人の1人になって、大学4年間＋社会人3年を回す育成スロットゲーム。
ゴールは AGP・アカスパ・JAF の3大会で優勝すること。

## ファイル構成

| ファイル | 中身 |
|---|---|
| `index.html` | 画面の骨組み（タイトルの文字など） |
| `js/settings.js` | ★ゲームの設定。パート名・能力名・確率・大会名・季節のできごと・称号・名前の候補など。主にここを直す |
| `css/style.css` | 見た目（色・文字・ボタン・演出） |
| `css/assets.css` | 光のエフェクト画像 |
| `js/engine.js` | 計算部分（抽選・順位・大会など） |
| `js/app.js` | 演出・音・画面の動き |
| `js/decor.js` | 立体文字の仕上げ・火花 |

## 公開方法（GitHub Pages）

1. GitHubで新しいリポジトリを作る（Public）
2. 「Add file」→「Upload files」で、このフォルダの中身をすべてドラッグして「Commit changes」
3. 「Settings」→「Pages」→ Source を「Deploy from a branch」、Branch を `main` / `/(root)` にして「Save」
4. 1〜2分後、`https://ユーザー名.github.io/リポジトリ名/` で公開される
