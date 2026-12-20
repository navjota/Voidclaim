# Voidclaim Systems Brief (frozen)
BUILD-SPEC+R1–R10 win. A verbatim,B events,claim-XP,shards unspent,A one-times→tech,repeatables stay. No fail/ads;plain effects;staged unlocks.
##1 State(server,save mutation+15s,migrate/clamp-never-wipe)
`{version:2,credits:100,lifetimeCredits:0,runLifetime:0,shards:0,lifetimeShards:0,prestiges:0,sector:0,skills:{mining|piloting|engineering|negotiation:{lvl:1,xp:0}},perks:{skill:{"5":"A|B"}},calling:null,inspiration:0,activeCharges:{skill:0},rigs:{mk1:0,mk2:0,mk3:0},shipTier:0,claimsUnlocked:[1],upgrades:{},tech:{lumen:0,lumenEarnedRun:0,lumenSpentRun:0,owned:[],forks:{},respecsUsed:0},abilities:{unlocked:[],equipped:[],readyAt:{}},consumables:{drillBit:0,snoreBubble:0,borrowedMap:0,choirCandle:0},pendingExpedition:null|{claimId,seed,startedAt,stage,eventIdx,haulMod,pool,loadout,consumable},seenEvents:[],stats:{expeditions:0,events:0,playSeconds:0,abilitiesFired:0,consumablesUsed:0,rigsBought:0},lastSeenEpochMs:0,settings:{muted:0,reducedMotion:0}}`
Ore auto-sell₡/u Fe2 Ni8 Ti30 Pt120 Void600;no inventory.
##2 Expedition
HOME→LAUNCH→FLIGHT→MINE⇄EVENT×2–3→RETURN→REPORT. Launch unlocked claim(best default),lock loadout,`seed=expeditions++`,save pending(resume same,anti-reroll).45–75s ship-avg,dur mods≥−60%.Tap diminishing cap+25%haul(Prism/Wide40).Events seeded,no repeat,clock pauses,exp1=#1.Return sell+XP/✦/drops,clear pending atomically.Var±25%,tutorial≥₡220,no-tap82/good125%.
% additive/bucket(Yield Price Dur Rig Event XP Offline)×across:`haul=base(1+tap)(1+ev)(1+min(pool,.25))skill·ship·claim·tech(1+.03shards)`;tech≤+60/loop,XPbonus≤+75.Check`clamp(50+5(lvl−DC),35,95)%`shown;safe always;gain+10–40%H,loss≥−10%H,never₡/rig/skill,fail½XP;reroll XOR DebProof.
|#Event|choices success/fail;safe|
|---|---|
|1Glint C1|DrillMin2+25/+5H;ScanEng2+15XP/+5;Leave+10XPMin|
|2Greg C1|SingNeg3+30/+XP;RidePil5−20dur+15/−5;Wide+5|
|3Deb C2|TradeNeg6+20/+XP;RacePil7+35/−10;Tea+25XPNeg|
|4DrillBit C2|RepairEng6+20/−5;PushMin7+30/−10;Spare+5|
|5Lunchbox C2|Open50%₡/sandwichXP;SellNeg5+15/sandwich|
|6Flare C3|RidePil10+40/−10;ShieldEng10+20/+5;Nap+30XPPil|
|7Beacon C3|DecodeEng11+35/+XP;AnswerNeg9+25/+XP;LogXP|
|8DoorRock C3|KnockNeg12+30/+XP;PickEng13+40/−5;Note+10next|
|9Eddy C3|SlingPil12+35−25dur/−10;AnchorMin11+25/+5;Drift+5|
|10Choir C4|HarmonMin16+40/−5;RecordNeg14+30/+10;Listen+40XPMin|
|11Freighter C4|BoardEng16+40/−5;TowPil17+35/−10;Mark+15|
|12Whispers C5|ListenMin20+50/−10;WhisperNeg20+40/+XP;Hum+10|
|13Bloom C5|HarvestMin22+60/−5;PhotoNeg18+30/+10;WaterEng18+45next/0|
|14Drone any|Declare+5;CharmNegDC4claim+20/−5;PhotoPilDC4claim+15/0|
##3 Rigs/ships/claims
Rig`base·1.15^ownedTier`;1stMk1₡300 then`3000·1.15^(n−1)`.Survey+2%exp/rig cap50@25.Claim rig×1/1.25/1.56/1.95/2.44.Online100/off50%.
Mk1₡3k .5Fe/s ₡60/m start;Mk2₡24k .75Ni/s360 C2;Mk3₡192k 1Ti/s1800 C3.
Ships exp×/dur/rig×:Scout0 1/60/1;Hauler15k1.35/55/1.2 odds;Prospector90k1.8/50/1.44 rare↑;Voidrunner720k2.5/45/1.73 Void-event.
Claims cost/gate/haul:1Dust—/—₡300=130Fe5Ni;2Shoals600/Min2 ₡1100=100Ni50Fe7Ti;3Reach45k/Min5 ₡2600=60Ti50Ni3Pt;4Deep90k/Min7 ₡4800=30Pt30Ti38Ni;5Rift1.8M/Min10+prestige1 ₡19k=22Void35Pt53Ti.
Repeat×1.15^n cap10 post-rig1:Spare250+2all;Drill600+4exp;Servo600+5rig;Drones800+2.5both(/lvl%).
##4 Skills
`xpNext=50lvl^1.6`cum2/5/7/10/15/20/30/50:50/951/2486/6686/20099/43439/127481/489710.L≤50(lvl−1)2%:MinExp EngRig NegPrice;Pil−1dur/lvl cap25,+.3ppChk cap10.51–99 cosmetic.
XP/exp×claim1/1.4/1.9/2.5/3.2:Min40Pil30Eng20Neg25;event`12+4tier`/½/8safe;tap1/10cap10;rigEng10+2rigs;claimMin100tier,oth50.Idle/rig/m Min.4Eng.5Pil.15Neg.2 cap6/6/2/3,off50%.Lowest+50%XP till≤3gap.Inspiration off≥1h10/h cap80,doubleXP,no expiry.
PerkA/B5/10/15/20/25,cap30,GM35/40/45/50;respec250lvl²₡,free prestige+1/skill<15.
Min5Deep rich5(+50u)tapcap−5/Wide tapcap40 tapXP×2 rich−2;10Vein rich+1tier25u/Splitter5th rich else−3;15Candle1st>1h+40/Night streak3+4cap16;20Void+25oth−5/HonestFeNiTi+15Void−10;25Greg wt×2 singwin rich/Deb race½lossXP win+15;30Rock rich+10haul+10.GM6y/3rich;tap10/Minchk8;claimXP15/varfloor10;8y/Void15.
Pil5Short dur−10haul−3/Scenic dur+10ev+20XP+25;10Steady chk+5/Dare≤50pay×2>80−25;15Wake postGreg3dur−15/Eddy grav/flare autosafe;20Reroll1noXP/Commit succ+8failXPfull;25Choir tap→nextdur−15/Silent1stev safe;30Courier dur−15succ+5.GMdur5/succ4;evXP20/rew10;reroll1/failloss½;dur8/GregDebwt1.5.
Eng5Oiled rig+10exp−2/Field exp+8rig−5;10Rest cap+2h/Double onlinerig+15;15Tenth free/Bespoke rig+8ship−10;20Deep rigmix+1tier/Surveycap80;25Sabbath cap12offXP75/Bells ret4h charge+30mrig25;30Wizard rig+15.GMrig8/cap2;rigcost8/ship8;trickle25/survey15;rig10/exp6.
Neg5Manners price5ev₡−10/Haggle ev₡25price−2;10Tip15→+20/Standing<1k+15;15DebTea wt×2tea price10next/Clerk claim−15+respec;20Rift Void20Pt5/BulkFeNiTi12Void−5;25Auction tip25/+30 nontip−3/Insurance loss½tip−5;30Favourite price10.GMprice6/ev15;tip5/losscap2;claim10/rig5;price8/DebClerkwt1.5.
Actives⚡10/up20/cap30,charge/20exp|2h,store2(3tech):MinCrack nextrich/+store/+1tierall;PilWake3dur−25/+10succ/tow5;EngChorus rig×2 10m/20mOff50/+25val;NegTea next30/next3 20/auction50.
Callings both≥12,1,switch prestige free else50k:ShepherdMinPil richdur−15 GregRich;ChapelMinEng rigrich½ Wobbly+30DC−4;BrokerMinNeg richsell15 GlintCoords;CourierPilEng savedDur→.5y/%cap10 FlareCharge;DiplomatPilNeg safe50fullXP DebJoint25;StewardEngNeg off15 DroneRebate.
##5 Tech✦+₡
Earn exp1 first+3 lvl3 claim8 newEv2 rigs5/10/20/30+5,≥3rigs1/15m on(off50cap8).~165/run,650full.Tier✦/₡/gate(prev;T3fork):1:5/250 rig1;2:12/2.5k C2;3:22/12k skill5(Acol rigs);4:36/60k skill6|C3;5:55/200k skill8|prestige;Combo10/8k T2both.Respec1free,10✦,refund✦100₡0.Reveal+recommend1.
ChapelEng:Servos rig15;Buttress survey3/rigcap75;Choir60s rig20×20⚡Bell+10CD5m|Vigil cap+2≤12 offer10off;Reliquary Mk2/3 10%nextTier(noVoid);Grand rig35⚡2hrig/ret|4h.
ShipsPil:Thruster dur−10;Canopy succ5 previewEv;Comet tapMeter⚡skipFlight|autoPil|Slow dur15haul30+1ev;Debris rich8reroll1;Psalm exp30 VoidC4⚡next≥125CD30m.
Acol:Novice rig10;Ledger autobuy>reserve bulk10;Tireless rig25on|Night offbuy≤3✦100;AcolExp25claimcap650/12m;Abbot rig30 autobuyRep⚡autopower.
VoidMin:Lens rare5;Lead XP20;Prism tapcap40⚡tap×2 10sCD3m|Resonance evgain25loss½;Panes VoidSell15 rich100;Ninth slot2 10%nebulaEv.
DipNeg:TeaDeb25;Stamp price8;Lullaby Greg~8⚡25H|40XPlow|3✦|Velvet tip15→20ev₡25;FastLane losscap10safe×2;Whale price15⚡DebCoop20 haul×2−25%.
Combo10/8k:CandleRefract ChapelVoid rig10exp5/10rigcap15;PilLedger ShipDip succ5 DebGreg+1✦;AbbotChoir AcolChapel wave1✦/h|Vigil+5.
##6 Power-ups
Pool§2,slot1/2VoidT5/3ChoirLoft,swap pre-launch,1consum,≤1/exp,serverCD:Candle+15u90 T1Drillhead;GregBless10u+1tier(noVoid)180 Lullaby(R8);DebProof autoEv150 Neg10;Surge accrual60×12s tap×2 120 Min10;Overtime rig100×60on600 Eng10;Psalm Void50u gain×2 240 prestige10shard|tech.
Consum cap3,1/exp,drop~1/5,%bestHaul:Bit+10u8;Bubble chk20cap95 6;Map rare×2+1ev12;CandleCDrefresh10.Prestige keep unlock/stock,CDreset.Late CD−15cap30,pool30max.
##7 Prestige/offline/save
≥1M run:`shards+=floor√(run/10k)`10=+30,+3/shard unspent.Keep skill/perk/Calling/unlock;reset₡rig claim ship repeat tech✦(refund30spent)run0 txn;free respec/Calling.Charter lifeShard10:₡500start25:Mk1+15✦50:succ5 100:C2 200:cap12 400:title.
Sector0Home1Ice+5Ni Greg/Flarewt2 2Crystal+5Ti Choir/Bloom2 3Derelict+5Pt Freight/Beacon/Door2 4+Deep+2/loopcap11.
Offline serverLast:`clamp(now−last,0,cap8+mod≤12)`rate50;grant rig/XP/✦/Insp once→stamp+report.Online100.
Export`{app:"voidclaim-tycoon",version:2,exportedAt,state}`import migrate/clamp/prereq→confirm;bad=nochange.Anti:server stamp/CD,seed,pending,txn,grant-once,caps,no auto-exp.Accept rig1m C2 2.5m tech≤3m prestige62–66m active/334–387 idle.
