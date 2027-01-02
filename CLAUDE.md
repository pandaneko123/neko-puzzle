# このリポジトリのルール

公開リポジトリのゲームサイト「ねこの遊び場」。「ねこの場所取り」「すべる猫」「森のかくれんぼ」「毛糸つなぎ」「ねこれんさ」がある。画面はTypeScript + Astro、順位表のAPIはCloudflare Workers + Durable Objects（SQLite）。`main` にpushすると、Cloudflareが自動で本番に公開する。

## コマンド
- `pnpm dev`：ビルドして手元で起動する（http://localhost:8787）。画面を直したら起動し直す
- `pnpm check`：型チェック・ビルド・テストをまとめて行う
- `pnpm puzzles`：`generate-puzzles.ts` の `PLAN` に足りない分だけ問題を作り、やさしい順に並べ直す。`PLAN` にない広さと星の問題は `retired-puzzles.json` へ移す。公開した問題は、遊んだ人の記録が使えなくなるので変えない
- `pnpm slides`：同じことを、すべる猫の問題で行う（`generate-slides.ts`）
- `pnpm forests`：森のかくれんぼの森を、足りない分だけ後ろに足す（`generate-forests.ts`）
- `pnpm yarns`：`pnpm puzzles` と同じことを、毛糸つなぎの問題で行う（`generate-yarns.ts`）
- `pnpm chains`：`pnpm puzzles` と同じことを、ねこれんさの問題で行う（`generate-chains.ts`）。全部作り直すと10分以上かかる
- `pnpm walks`：問題を足りない分だけ作り、並べ直すことを、おさんぽ猫の問題で行う（`generate-walks.ts`）。全部作り直すと10分以上かかる

## 構成
- `src/pages/index.astro`：ゲームを選ぶ画面（猫の町）。動きは `src/scripts/town.ts`、絵は `src/lib/town.ts`
- `src/lib/games.ts`：選ぶ画面に並べるゲーム。森のかくれんぼは町に出さず、`/mori/` でだけ遊べる
- `src/pages/neko/index.astro`：ねこの場所取りの見た目
- `src/scripts/game.ts`：ねこの場所取りの盤面の動き。`ranking.ts` は順位表の表示と送信（全ゲーム共通）。`name.ts` はニックネームの保存（町の画面と共通）
- `src/pages/suberu/index.astro`、`src/scripts/suberu.ts`：すべる猫の見た目と動き。ルールは `src/lib/slide.ts`、最短の手数と難しさは `src/lib/slide-solve.ts`、盤面の絵は `src/lib/slide-art.ts`、途中経過は `src/lib/slide-progress.ts`、問題は `src/data/slides.json`（手で書き換えない）
- `src/pages/mori/index.astro`、`src/scripts/mori.ts`：森のかくれんぼの見た目と動き。ルールは `src/lib/forest.ts`、途中経過は `src/lib/forest-progress.ts`、森は `src/data/forests.json`（手で書き換えない）。順位は時間ではなく回数で比べ、API と保存では `seconds` に回数を入れる
- `src/pages/keito/index.astro`、`src/scripts/keito.ts`：毛糸つなぎの見た目と動き。ルールとなぞる処理は `src/lib/yarn.ts`、答えの数と手間は `src/lib/yarn-solve.ts`（問題作りとテスト用）、盤面の絵は `src/lib/yarn-art.ts`、途中経過は `src/lib/yarn-progress.ts`、問題は `src/data/yarns.json`（手で書き換えない）
- `src/pages/rensa/index.astro`、`src/scripts/rensa.ts`：ねこれんさの見た目と動き。猫が着地するときと消えるときの動きは `src/scripts/rensa-effects.ts`、ルールは `src/lib/chain.ts`、全部の置き方を試す処理は `src/lib/chain-solve.ts`（問題作りとテスト用）、猫の絵は `src/lib/chain-art.ts`、途中経過は `src/lib/chain-progress.ts`、問題は `src/data/chains.json`（手で書き換えない）
- `src/pages/osanpo/index.astro`、`src/scripts/osanpo.ts`：おさんぽ猫の見た目と動き（順位表と町の建物は、まだない）。ルールは `src/lib/walk.ts`、全部の置き方を試す処理と星の決まりは `src/lib/walk-solve.ts`（問題作りとテスト用）、盤面の絵は `src/lib/walk-art.ts`、途中経過は `src/lib/walk-progress.ts`、問題は `src/data/walks.json`（手で書き換えない）
- `src/styles/game.css`、`src/components/`：ゲームの画面で共通の見た目と部品。直すと全ゲームに効く
- `worker/index.ts`：順位表のAPIと保存。保存場所はゲームごとに別で、ねこの場所取りの `main` という名前を変えると記録が見えなくなる。表の形を変えるときは、本番の記録が残るように書く
- `src/lib/record.ts`：記録の検証。画面とAPIの両方で使う
- `src/lib/puzzle.ts`：ルールの判定、解く処理。画面に依存させない
- `src/lib/effort.ts`：解くのにかかる手間を測り、難しさの星を決める
- `src/lib/progress.ts`：途中経過の形と読み込み
- `src/data/puzzles.json`：問題。手で書き換えない
- `src/data/retired-puzzles.json`：一覧から外した問題。記録を総合順位に残すために使うので、消さない
- `scripts/generate-puzzles.ts`：問題を作る
- `tests/`：テスト。全問題の答えが1つだけかも確かめる
- `docs/requirements.md`：要件。書かれていない機能は作らない

## 進め方
- 要件があいまいなときは、推測で作らず質問する
- `main` に直接コミットしない。1機能ごとにブランチを作る
- ルールや保存の処理を変えたら、テストも書く。画面を変えたら、スマホの幅とPCの幅で確かめる
- 終わったと言う前に `pnpm check` を通す。失敗したら、その結果をそのまま伝える
- テストを通すために、テストを消したり緩めたりしない

## 守ること
- APIキー、パスワード、個人情報をコミットしない
- 外から届いたデータは、API側で必ず検証する。名前は文字として表示し、HTMLとして扱わない
- ほかのゲームのコード・絵・問題を写さない
- 色だけで情報を伝えない。キーボードでも遊べる状態を保つ
- 公開（デプロイ）と、依存パッケージの追加は、先に確認を取る
