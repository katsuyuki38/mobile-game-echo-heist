# Mobile release flow

Checklist to build, test, and ship a mobile game (iOS/Android). Tweak terms for your engine/tooling.

## Preparation
- Platforms: pick iOS/Android targets, minimum OS, device matrices.
- Tooling: confirm engine version, build system (CI), signing certificates/profiles/keystores.
- Compliance: privacy policy, age rating, GDPR/CCPA prompts, third-party SDK disclosures.

## Build
- Set up automated builds per platform with versioning (build number/CFBundleVersion, versionCode).
- Configure feature flags for live tuning; keep server endpoints configurable.
- Enable crash/analytics SDKs early for QA (Crashlytics, Sentry, etc.).
- Size and performance: compress assets, limit cold-start time, verify memory budgets.

## Test
- Functional: critical path (onboarding, payments, progression), network loss/restore, resume from background.
- Device coverage: target low/mid/high tier devices; test both Wi-Fi and cellular.
- Store requirements: push notifications permission flow, privacy manifest/attestation where required.
- Playtests: short-session ergonomics (1–5 minutes), touch targets, readability.

### Echo Heist focus tests
- Async integrity: ghost replay tamper resistance, trap placement validation server-side, reward issuance after replay verification.
- Timing: attack run ≤90s、防衛配置 ≤30s を端末性能ごとに計測。バックグラウンド/復帰後のタイマー整合性。
- Network: entry/exit with latency, packet loss,切断→再接続でリプレイ/報酬が二重・欠損しないか。
- Tickets/economy:攻撃チケット再生・上限、クラフト/アップグレードの課金と巻き戻り検証、広告視聴リワードの重複防止。
- Social/crew:トラップテンプレ共有と適用、週末イベントのスケジュールと報酬配布、ランキング更新の遅延/不整合。
- Anti-cheat:クライアント時計改ざん、リプレイ改変、罠座標/ヒット判定改ざんの検出とブロック。
- Telemetry sanity:チュートリアル完了率、run結果、罠トリガー、アラーム状態、支出/収入、招待経路が全て計測・属性付けされること。

#### Timing measurement playbook
- Devices: low/mid/high tier on iOS/Android。画面録画＋ロガーで計測。
- Attack: start→relic→exfilで90s以内に完結するか。BG/復帰後のタイマー差分は±200ms以内。
- Defense:罠設置開始→確定まで30s以内。無操作で30s経過した場合の自動保存/キャンセル挙動を確認。
- FPS: 攻撃HUDで60fps維持（目標）。ドロップ率と入力遅延を記録。

## Submit and release
- Prepare store assets: icon, screenshots, trailer, description, keywords, localized text.
- Fill store metadata: content rating, privacy labels, export compliance, contacts.
- Run pre-submission checks (TestFlight/internal testing/closed testing). Capture release notes and known issues.
- Stage rollout: gradual percentage release; monitor crash rate, ANR, and session metrics before full rollout.

## Operate
- Set up monitoring: crash/ANR alerts, payment errors, matchmaking/latency dashboards.
- Liveops hooks: remote configs, limited-time events, offers; establish cadence.
- Support: in-app help link, FAQ, contact channel; track common issues for hotfixes.
