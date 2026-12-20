# Voidclaim Tycoon — Build Spec (synthesis, source of truth)
Read ARCHITECTURE.md + spec/A-economy.md, B-progression.md, C-ui-graphics.md, D-qa-fun.md in ~/workspace/space-mining-tycoon/. Total spec ~41k chars (under 60k).

## Coordinator resolutions
- Economy numbers from A adopted verbatim (rigs/ships/claims/upgrades/XP/sim). Claim costs deliberately break x8-12 chain (600/45k/90k/1.8M) — approved, chain would make late tiers unreachable pre-prestige. First rig subsidised 300 approved.
- Skill gates: use A's (Mining 2/5/7/10) — B's higher gates would dead-zone; B milestones keep but shift claim milestones to A's gates.
- B frozen-safe defaults adopted: Engineering perks = +2h offline cap (not rate), every 10th rig free (not growth change). Shards never spent, +3%/shard.
- Events: B's 14 events, loss cap -10%, safe option always, success% shown.
- D exploit defences adopted: server-stamped lastSeen, offline clamp 0-8h@50% grant-once, tap bonus cap +25% diminishing, event seed from stats.expeditions incremented at launch, prestige txn zeroes runLifetime, server validates save ranges (clamp, never wipe).
- Schema amendment: add pendingExpedition:{claimId,seed,startedAt,stage} nullable for resume/anti-reroll.
- Graphics: C's VoidEngine as specified. Honest 2D, not AAA 3D.
- Fun gate D §1 is acceptance criteria.

## Build order
1. Game Dev Room (game-dev-room) fullstack docs/tracking.
2. Voidclaim Tycoon (voidclaim-tycoon) fullstack game.
3. Verify both, update Dev Room + Studio.

## Amendment 2026-12-20
Graphics line superseded by VOIDENGINE-SPEC.md (WebGL2/Three.js) written to ART-BOOK.md (gothic-cute-futuristic). Release Portability: VOIDENGINE-SPEC.md §14. Planning finalized — production only on Navjot's go-ahead.
