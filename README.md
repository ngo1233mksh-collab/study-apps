# study-apps

自分用の資格学習アプリ（スマホ向け・ビルドなしの HTML / CSS / JavaScript）。GitHub Pages で公開しています。

| フォルダ | アプリ | 問題 |
|---|---|---|
| `itpass/` | ITパスポート 学習アプリ | IPA の公開問題（各問題に出典を表示。IPA の過去問題の使用条件にもとづいて利用） |
| `cloudcert/` | クラウド資格 学習アプリ（AWS Cloud Practitioner） | すべてオリジナル問題。根拠は各問題に載せた公式ドキュメント |

- 学習の記録は、各端末のブラウザ（localStorage）にだけ保存されます。
- `cloudcert/` のテスト：`cd cloudcert && npm test`（Node 22）。画面の確認：`node scripts/shot.js <出力フォルダ>`（Playwright）。
- 設計書と計画：`cloudcert/docs/superpowers/`
