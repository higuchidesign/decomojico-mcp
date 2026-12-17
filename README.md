# deco mojico MCP 窓口（Cloudflare Workers 版）

Claude や ChatGPT などの AI から deco mojico を使えるようにする「窓口」です。

- AI が設計図（deco-spec）を書いて `build_design` を呼ぶと、**デザインが開くリンク**が返ります。
- 設計図はリンクの中に丸ごと入っています。**サーバーには何も保存しません**。
- 描画もユーザーのブラウザで行います。サーバー側は JSON を確かめて圧縮するだけです。
- 無料プランの範囲（1 日 10 万リクエスト）で動きます。ログインも不要です。

## 中身

| ファイル | 役割 |
|---|---|
| `src/index.js` | 本体（MCP の受け答えと設計図のチェック） |
| `src/catalog.json` | スタイル・アニメ・図形・フォント・効果音などの一覧（4 言語） |
| `src/guide.md` | AI 向けの設計図の書き方（英語） |
| `build.mjs` | 上の 2 つを Worker が読める JS に変換 |
| `test/test.mjs` | 動作テスト（`npm test`） |
| `wrangler.toml` | Cloudflare の設定。`APP_URL` にアプリの URL を書きます |

## 道具（AI から見えるもの）

- `get_spec_guide`：設計図の書き方
- `list_styles`、`list_animations`、`list_shapes`、`list_fonts`、`list_extras`：使える名前の一覧
- `build_design`：設計図をチェックしてリンクを返します。間違いがあれば「もしかして」の候補付きで返します。

## デプロイ手順（GitHub → Cloudflare Workers Builds）

1. GitHub に新しいリポジトリ `decomojico-mcp` を作り、このフォルダの中身をそのまま入れてプッシュします（GitHub Desktop で OK）。
2. Cloudflare ダッシュボード → Workers & Pages → 作成 → 「Git リポジトリをインポート」で `decomojico-mcp` を選びます。
   - ビルドコマンド：空欄のまま（`src/catalog.js` と `src/guide.js` は作成済み）
   - デプロイコマンド：`npx wrangler deploy`（初期値のまま）
3. デプロイが終わると、`wrangler.toml` の設定で **mcp.mojico.ai** が自動でつながります（mojico.ai が同じアカウントにあるため）。
   うまくつながらないときは、Workers → decomojico-mcp → 設定 → ドメインとルート → カスタムドメインに `mcp.mojico.ai` を追加します。
4. ブラウザで https://mcp.mojico.ai/ を開くと、mojico.ai/ai/ に移動すれば成功です。AI に登録するのは **https://mcp.mojico.ai/mcp** です。

## AI への登録

- **Claude**：設定 → コネクタ → カスタムコネクタを追加 → URL に `https://…/mcp`
- **ChatGPT**：設定 → コネクタ（開発者モード）→ 作成 → URL に `https://…/mcp`、認証なし
- **Claude Code など**：`claude mcp add --transport http decomojico https://…/mcp`

## アプリ側を更新したとき

スタイルやアニメを増やしたら、カタログを作り直して再デプロイします。

```
python3 gencat.py      # アプリを localhost で開いて catalog.json を書き出す
node build.mjs         # catalog.js・guide.js を作り直す
# GitHub にプッシュすると自動でデプロイされます
```

## お金がかからない理由

- 保存なし（KV・R2・D1 を使わない）
- 画像や動画の書き出しはユーザーのブラウザで行う
- Workers の無料枠を超えると、その日はエラーになるだけで請求はされません（有料プランにしない限り）
