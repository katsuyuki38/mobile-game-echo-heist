# STATUS — Echo Heist

## Direction
- 非同期ハイスト「Echo Heist」を軸に、攻撃90s/防衛30s、ゴースト＋罠でPvP防衛を構築。
- サーバー権威で報酬とリプレイ検証。クライアントは軽量・短セッション。

## Priorities
- P0: アンチチート（リプレイ署名/再シム/罠検証/時計改ざん検知）、報酬サーバ決定、同期実装（Intentキュー＋idempotency）、テレメトリP0送信。
- P1: パフォーマンス（攻撃HUD常駐アセット、90s/30s計測）、防衛UX（30秒で罠設置完了）、クルー/イベント体験。
- P2: リプレイ保管コスト設計、コスメ/マスタリの長期進行、UI細部。

## Next milestones
- 同期・テレメトリの実装着手：`data/intent-queue.ts`, `data/telemetry-client.ts` のstub置換（HTTP/keystore/オンライン判定/P0判定/リトライ動作）。
- チュートリアル最終文言FIXとUI反映：`game-design/concept.md` のスクリプト表、`ui/screen-layout.md` のコピーに合わせる。
- QA準備：`docs/mobile_release_flow.md` のEcho Heistテスト観点で計測手順と許容値に沿ってケース化。

## Key files
- 概念/ゲームデザイン: `game-design/concept.md`
- 同期/テレメトリ設計: `data/architecture.md`
- UI/状態遷移/エラー: `ui/screen-layout.md`
- 実装雛形: `data/intent-queue.ts`, `data/telemetry-client.ts`
- QA観点: `docs/mobile_release_flow.md`
