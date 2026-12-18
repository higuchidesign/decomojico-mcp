# deco mojico MCP server

[![mcptry](https://mcptry.com/badge/io.github.higuchidesign/decomojico)](https://mcptry.com/servers/io.github.higuchidesign/decomojico)

<!-- mcp-name: io.github.higuchidesign/decomojico -->

Make decorated, animated text designs from a chat with Claude, ChatGPT or any MCP client.
Ask "make a cute POP for our new strawberry latte, ¥580, with a little motion" and you get a link
that opens the finished design in [deco mojico](https://deco.mojico.ai/), a free browser-based lettering editor.
Edit it there, then export PNG / SVG / PDF / GIF / MP4.

- **Endpoint:** `https://mcp.mojico.ai/mcp` (Streamable HTTP)
- **Auth:** none. Free, no sign-up
- **Storage:** none. The design blueprint lives inside the returned link; nothing is stored on the server
- **Docs:** https://mojico.ai/en/ai/ ・ **Privacy:** https://mojico.ai/en/privacy/ ・ **Contact:** info@mojico.ai

## What it can do

- 100 decorated text styles (neon, gold, sticker, 3D, knockout, Japanese, seasonal…)
- 90+ entrance / emphasis / exit animations with optional sound effects, multi-page slideshows
- Shapes (stars, speech bubbles, ribbons, arrows…), background patterns, text bands (“zabuton” boxes)
- Fonts for Japanese, Latin, Korean and Chinese
- Canvas presets for Instagram, X, YouTube thumbnails, A4 posters, business cards and more

## Tools

| Tool | Type | What it does |
|---|---|---|
| `get_spec_guide` | read-only | How to write a deco-spec design (format, example, tips) |
| `list_styles` | read-only | Text styles, filterable by category or keyword |
| `list_animations` | read-only | Animation effects (in / emphasis / out) |
| `list_shapes` | read-only | Shapes and their options |
| `list_fonts` | read-only | Fonts by group (Japanese, Latin, Korean, Chinese) |
| `list_extras` | read-only | Canvas sizes, patterns, sounds, auto-animation moods |
| `build_design` | read-only | Validates a deco-spec and returns a link that opens the design |

## Connect

- **Claude:** Customize → Connectors → Add → Custom → Web → URL `https://mcp.mojico.ai/mcp`
- **ChatGPT:** Settings → Apps → Advanced settings → Developer mode → Create app → URL above, no authentication
- **Claude Code:** `claude mcp add --transport http decomojico https://mcp.mojico.ai/mcp`
- **Other clients (JSON config):**

```json
{ "mcpServers": { "decomojico": { "type": "http", "url": "https://mcp.mojico.ai/mcp" } } }
```

## Example prompts

- “Make a warm bakery POP that says ‘Fresh from the oven’”
- “HAPPY BIRTHDAY in a poppy style with a sparkly entrance animation”
- “An Instagram square for our Christmas sale, Dec 20–25, 20% off”
- “한글로 ‘사랑해’ 를 귀엽게 만들어 줘”

## Privacy

The server only answers tool calls: it returns catalog lists, and validates and compresses the blueprint it receives into a link.
It does not store blueprints, and it does not receive or record any other part of your conversation. Full policy: https://mojico.ai/en/privacy/

## License

The server code in this repository is provided for running the deco mojico connector. Designs you make are yours; see the [Terms of Use](https://mojico.ai/en/terms/).

---

# 日本語：deco mojico MCP 窓口（Cloudflare Workers 版）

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
