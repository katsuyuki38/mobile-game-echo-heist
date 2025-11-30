# Mobile UI layout — Echo Heist

## Critical flow (1–2 taps from home)
- Home (district map with heat) → Attack → Defense → Upgrade. Keep attack ticket count and next regen visible.
- Floating CTA: "Start Heist" when tickets >0; otherwise "View Defense" or "Contracts".

## Screens
- Home/Map: district cards with heat level, mutator badge, recommended target. Quick access to crew and contracts.
- Loadout: gadget slots (2–3), trap preview (locked during attack), entry route selector; timers and mutator hint.
- Attack HUD: big thumb-friendly controls (tap/hold/slide), timer, alarm meter, relic progress. Minimal text, high contrast.
- Defense setup: top-down nodes to place 2–3 traps along your ghost path; show path playback and trap validity feedback.
- Results: rewards, crew contributions, replay share button, quick rematch. Show defense setup prompt immediately after attack.
- Crew: roster, shared trap templates, weekend event status, contributions.
- Contracts/Events: daily/weekly objectives, mutator info, rewards claim.

## Navigation pattern
- Bottom nav or tabbed hub: Home/Map, Crew, Contracts, Inventory. Attack/Defense are modal flows that return to Home.
- Quick exit/back from Loadout/Defense to avoid dead-ends; confirm on exit if mid-setup.

## HUD/Controls
- Keep primary actions at bottom, status at top. Avoid edge swipes; offer left/right-hand switch and larger tap targets.
- Timer and alarm should remain visible; trap hit indicators lightweight. Haptics for hits/alarms, toggleable.

## Performance & assets
- Lazy-load replays and cosmetics; keep attack HUD assets resident. Prefer vector/atlas for UI icons.
- Keep overlays light to maintain 60fps on mid-tier devices.

## Accessibility
- Scalable text, high contrast theme option, haptics toggle, auto-vault assist. Tutorial messaging concise with visuals.

## Text wireframes (rough)

Home / Map
```
 [Logo][Tickets: 2/2 regen 12m]      [Crew]
 -------------------------------------------------
 | District: Bronze      | Heat: 120 | Mutator: Fog|
 | Target A   [Start Heist]  [Details]            |
 -------------------------------------------------
 | Contracts: crack 2 alarms (1/2) | Claim ->     |
 -------------------------------------------------
[Start Heist]   [Defense]   [Contracts]   [Inventory]
```

State transitions / errors (key cases)
- Start Heist: disabled when tickets=0 → show tooltip "回復まで12分"; offer "Defense" CTA instead.
- Loadout: missing required gadget? disable Start with inline hint; network loss → retry banner, keep selection cached.
- Attack: disconnect mid-run → auto-pause, attempt resume; if not possible, mark session invalid and consume ticket only on server.
- Defense setup: invalid tile → inline error; placement timeout → auto-save last valid set or fallback to previous defense.
- Results: reward grant failure → show "pending" state, do not display amounts until receipt arrives; allow background fetch.
- End heist offline: show "接続後に報酬付与" and queue payload; on final failure show error with support code.
- Trap set offline: show "再接続後に防衛を更新" and keep previous defense active.
- Ads reward fail: show "報酬未付与。再試行中"; after max retries, show "今回は付与できませんでした".

Tutorial overlay copy (JP)
- Move: 「進もう」
- Jump: 「ジャンプ」
- Hack: 「ハック」
- Goal: 「レリックを取って脱出」
- Trap: 「罠をここに置こう」
- Watch: 「攻撃を再生中」 / 「スキップ」
- Crew: 「クルーに参加しよう」

Loadout -> Attack HUD
```
 Loadout: Entry: Vent  Mutator: Fog  Timer:90s
 Gadgets: [EMP] [Decoy]  Trap preview (locked)
 [Start]

 ATTACK HUD
 [Timer 1:30] [Alarm meter  ▢▢▢▢ ] [Relic 40%]
       (Safe zone)
  <tap/hold>   [Jump]   [Hack]   [Gadget]
 [Pause]                           [Exit]
```

Defense setup (post-run)
```
 [Your ghost playback ►◼︎◼︎◼︎◼︎◼︎ Exit]
 Place traps (2/3):  [Spike] [Decoy] [Stun]
 Map grid (tap to place) shows valid tiles; trap icons snap to path.
 [Confirm defense]    [Back]
```

Results / Replay share
```
 [Rewards] Credits +120 | Chips +5 | Parts +2
 Defense set?  Yes (2 traps placed)
 Crew contrib: +10
 [Replay 15s] [Share code/QR] [Rematch]
```
