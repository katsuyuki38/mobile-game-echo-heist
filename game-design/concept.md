# Game concept — "Echo Heist"

Asynchronous heist runs where your playthrough becomes the trap for others. Each heist has two roles: attack (grab and exfil) and defense (set patrols/traps based on your last run). Fast, tactile controls for short sessions; meta is about reading human patterns, not perfect AI.

## Core loop (3–5 min)
- Plan: pick entry route, gadget loadout, and exit. Heat level determines guard density.
- Attack run: swipe/tap to time hops, disable nodes, grab relic before the timer. Runs are 90 seconds max.
- Exfil + bank: escape to earn credits, schematics, and crew rep.
- Defense imprint: your ghost path becomes the patrol baseline; place 2–3 traps along it to trick other players.
- Upgrade: tune gadgets (EMP, decoys), boost stealth window, unlock new entry points; rematch higher-heat districts.

## Session flow
- First session: guided micro-heist with only one patrol line; shows both roles in 2 minutes.
- Standard: 2 attack tickets per session; after each attack, you immediately set defense traps on that same map.
- Breaker events: optional hard rooms with double rewards and a random mutator (fog, silent alarms, moving vault).

## Progression
- District tiers (Bronze/Silver/Gold) with escalating heat. Clearing a tier unlocks a new gadget slot and trap type.
- Crew rank: shared stash and trap templates; crew milestones unlock cosmetic vault skins and banner cards.
- Player mastery tracks per gadget and per trap, giving minor stat perks and visual upgrades.

## Economy
- Soft currency: Credits from successful exfil, crew assignments, and defense wins.
- Premium: Chips for accelerating crafting, cosmetic unlocks, premium season pass.
- Energy: 2 attack tickets regen over time; defense play is free.
- Sinks: gadget crafting, trap upgrades, rerolling mutators, cosmetic slots, crew stash upgrades.

## Social / PvP
- Async PvP: you attack other players' vaults; your defense ghost is what they face.
- Crews: small groups share trap templates and rotate heat bonuses; optional crew wars on weekends (district control).
- Leaderboards by district heat rating and by successful defenses.
- Sharing: lightweight replay share (15s highlight) and invite via code/QR.

## Liveops
- Daily contracts ("crack 2 silent alarms", "defend with decoys only").
- Weekly mutator set for all heists; seasonal themes that reskin traps and vault props.
- Limited-time gadgets or traps entering the pool for two weeks, then rotated.
- Feature flags for tuning guard speed, alarm timers, and reward multipliers.

## Onboarding
- 2-step tutorial: 1) grab-and-exit with no guards, 2) place your first trap and watch a bot attack it.
- Default control sensitivity tuned for single-thumb; accessibility toggle for larger tap targets and auto-vault assist.
- Early missions force success (no fail state) but still log timing for difficulty calibration.

### Tutorial beats (detailed)
- T0: Cold start → tap Start Heist (auto-fills loadout). Coach marks for move/jump/hack; no guards/alarms.
- T1: Pick up relic and exit within 45s; forced success. Log time and control scheme selection.
- T2: Defense setup: auto-play ghost, guide to place 2 traps on suggested tiles; must place to continue.
- T3: Watch a bot attack your defense (fast-forwardable). Show hit markers; grant small reward.
- T4: Surface crew join CTA and contracts; lock PvP until tutorial complete to avoid mismatch.

### Tutorial UX specifics
- Total target time: ~2–3 minutes end-to-end; each step <45s.
- Copy length: keep prompts <40 chars; use icons for actions (jump/hack) with a single verb.
- Accessibility: larger tap targets enabled by default in tutorial; haptics on hits/alarms can be toggled.
- Fail handling: no fail state; if idle for 10s, auto-play hint arrows; auto-complete after 60s of inactivity.
- Audio/visual: one distinct SFX per action (move/hack/trap place); alarm muted in tutorial to avoid stress.

### Tutorial copy (JP, draft)
- T0 Move: 「進もう」 / Icon: ↔︎ drag
- T0 Jump: 「ジャンプ」 / Icon: ⬆︎
- T0 Hack: 「ハック」 / Icon: ⚡
- T1 Goal: 「レリックを取って脱出」
- T2 Trap: 「罠をここに置こう」 / Icon付きタイルハイライト
- T3 Watch: 「攻撃を再生中」 / 「スキップ」ボタン併記
- T4 Crew: 「クルーに参加しよう」 / CTAボタン

### Tutorial script table (finalize draft)
| Step | Screen | Copy | Action | Notes |
| --- | --- | --- | --- | --- |
| T0 | Attack HUD | 進もう | swipe/drag | No guards, 10s auto-hint |
| T0 | Attack HUD | ジャンプ | tap ⬆︎ | Single gap |
| T0 | Attack HUD | ハック | tap ⚡ | One node, no timer |
| T1 | Attack HUD | レリックを取って脱出 | CTA: GO | Forced success, <45s |
| T2 | Defense setup | 罠をここに置こう | tap tile | Highlight 2 tiles |
| T3 | Replay view | 攻撃を再生中 / スキップ | button | Fast-forward allowed |
| T4 | Home | クルーに参加しよう | CTA: Join | Locks PvP until done |

### Tutorial timing/flow (finalize)
- Target total: 2分以内。各ステップ <30–40秒。無操作60秒で自動完了。
- Cutscene: なし。ボイスはSFXのみ。テキストは1–2行/40字以内。
- Skip rules: T3（攻撃リプレイ）はスキップ可。T0–T2はスキップ不可。
- Inputs: 片手操作前提。アクセシビリティON（大きめタップ）を初回のみデフォルトON。
- Exit: チュートリアルを閉じると、再開時にT0からやり直し。完了済みならスキップ可能。

## Instrumentation (light)
- Tutorial: completion time, retries, control scheme chosen.
- Run: entry chosen, time-to-relic, exfil success, triggers per trap type, alarm state, disconnects.
- Economy: spend/earn per currency, reroll counts, ad views, pass progression.
- Social: attack vs defense win rates, crew participation, share/QR open and install-attribution.

## Risk/notes
- Ghost replayと罠配置の改ざん防止が必須。
- 報酬は必ずサーバ認証。クライアントは軽量に保つ。
- 攻撃<2分、防衛<30秒を死守しないとテンポが崩れる。

## Backlog from risks
- [P0] Anti-cheat — リプレイ署名＋再シム、罠座標バリデーション、時間改ざん検知を実装（サーバ/クライアント）。Owner: SRE/BE, ETA: T-2w.
- [P0] Reward auth — heist endをサーバ決定にし、署名付きレシート返却。オフライン時は仮リワード表示せず保留。Owner: BE, ETA: T-2w.
- [P1] Performance — 攻撃HUD常駐アセットとメモリ予算を定義、端末ごと90s/30sタイム計測。Owner: Client, ETA: T-3w.
- [P1] Defense UX — 罠設置UIを30秒以内で完了させる導線（ゴースト自動再生＋有効タイル誘導＋2〜3タップ）。Owner: UX/Client, ETA: T-3w.
- [P2] Replay storage — リプレイTTL/圧縮方式を決定し、オブジェクトストレージコスト試算。Owner: BE/Data, ETA: T-4w.
