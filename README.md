## 📝 Now / WIP
- 前回: Echo Heistのコアループ/経済/Liveops/計測に加え、API雛形、UIワイヤー、同期ポリシー、テレメトリ優先度/P0スキーマ/送信疑似コード、サーバーパイプライン、意図キュー疑似コード、チュートリアル最終タイミング/コピー案を追加。方向性・優先度は docs/STATUS.md に集約。
- 次に見る: game-design/concept.md (チュートリアル詳細/バックログP0〜P2/コピー案), data/architecture.md (API+同期+テレメトリ契約+シーケンス+送信/意図キュー疑似コード+パイプライン+TS風サンプル+処理スケルトン+エラーハンドリング+SQLiteスキーマ), ui/screen-layout.md (ワイヤー/状態遷移/エラーメッセージ/チュートリアル文言), data/intent-queue.ts (実装雛形), data/telemetry-client.ts (実装雛形)
- 未決: 1) オンライン/オフライン同期の実装レベル設計（コード化） 2) チュートリアル演出・最終コピー確定 3) テレメトリ送信の実装（順序・バッチ条件・リトライの実コード）
- ログ/テスト: docs/mobile_release_flow.md のQAチェックリスト（Echo Heist観点/計測手順追記済み）、ビルドログなし

# Mobile Game Project

Starter workspace to plan and build a mobile game. Includes folders for design, client UI, backend/data notes, and release checklists.

## Structure
- `docs/`: Build/release flow and checklists for mobile platforms.
- `game-design/`: Game concept, core loop, economy, instrumentation notes.
- `data/`: Backend/data architecture for game state, matchmaking, and telemetry.
- `ui/`: Screen layout guidelines and UI/UX principles for mobile.

## Quick start
1) Draft the core loop and pillars in `game-design/concept.md`.
2) Outline backend/services and client data sync in `data/architecture.md`.
3) Sketch mobile screens and flows in `ui/screen-layout.md`.
4) Plan build, QA, and store submission steps in `docs/mobile_release_flow.md`.

## Mobile game essentials
- Decide platform targets (iOS/Android), engine/tooling, and build pipeline.
- Keep client light; move critical logic server-side where possible.
- Design for short sessions, clear onboarding, and offline tolerance.
- Prepare store assets, compliance (privacy/age rating), and crash reporting.
