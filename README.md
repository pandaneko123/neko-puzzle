# ねこの遊び場

猫の町からゲームを選んで遊ぶ、パズルのサイト。

## ねこの場所取り

猫たちを、けんかしないように部屋へ1匹ずつ入れるロジックパズル。4×4から10×10まで、全70問。難しさは入門と星1〜7で示す。

- 1つの部屋（同じ色）に1匹
- 縦の列にも、横の行にも1匹ずつ
- 斜めも含めて、隣り合えない

どの問題も答えは1つで、論理だけで解ける。

## すべる猫

氷の上をすべって、魚の所で止まるパズル。6×6から10×10まで、全50問。難しさは入門と星1〜7で示す。猫は、壁か家具に当たるまで止まれない。

## 順位表

ニックネームを入れると、初めて解いたときの時間が順位表に載る。順位はゲームごとに分かれている。

遊ぶ：https://neko-puzzle.pandaneko123.workers.dev

## 動かし方

Node.js 22.23.4以上とpnpmが必要。

```sh
pnpm install
pnpm dev
```

http://localhost:8787 を開く。順位表も手元だけで動き、公開中の記録には影響しない。

## 確認

```sh
pnpm check
```

型チェック・ビルド・テストを行う。同じ内容がGitHub Actionsでも動く。

## 作り

画面はAstro、順位表はCloudflare WorkersとDurable Objects（SQLite）。`main` に載せると自動で公開される。問題は `pnpm puzzles` と `pnpm slides` で足し、`src/data/` に入れてある。

AIエージェント（Claude Code）と一緒に開発している。ルールは [CLAUDE.md](CLAUDE.md)、要件は [docs/requirements.md](docs/requirements.md)。
