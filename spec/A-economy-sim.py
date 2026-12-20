import math

# --- Design parameters (draft v1) ---
CLAIMS=[ # name, cost, mining_gate, exp_base_credits_per_expedition(avg incl events/tap), rig_mult
 ("Dust Belt",0,1,300,1.0),
 ("Nickel Shoals",600,2,1100,1.25),
 ("Titanium Reach",45000,5,2600,1.5625),
 ("Platinum Deep",90000,7,4800,1.953),
 ("Voidcrystal Rift",1800000,10,19000,2.44), # prestige>=1, not in run1 sim
]
SHIPS=[ # name,cost,exp_mult,duration_s,rig_mult
 ("Scout",0,1.0,60,1.0),("Hauler",15000,1.35,55,1.2),
 ("Prospector",90000,1.8,50,1.44),("Voidrunner",720000,2.5,45,1.728)]
RIGS=[ # name,base_cost,credits_per_sec,claim_req(index)
 ("Mk1",3000,1.0,0),("Mk2",24000,6.0,1),("Mk3",192000,30.0,2)] # Mk1 first rig subsidised 300
REPEAT=[ # id,base_cost,kind,mult_per_level,cap  cost x1.15^owned
 ("drillbits",600,"exp",0.04,10),("servos",600,"rig",0.05,10),("drones",800,"both",0.025,10),("spares",250,"both",0.02,10)] # additive +%/lvl
UPGRADES=[ # id,cost,kind,mult  kind: exp,rig,xp,dur
 ("handdrill",750,"exp",1.10),("rack",1500,"exp",1.10),("beacon",2700,"exp",1.10),
 ("drill1",9000,"exp",1.12),("scanner",18000,"exp",1.10),("overclock",13500,"exp",1.06),
 ("cargo1",37500,"exp",1.12),("auto1",45000,"rig",1.20),("drives",90000,"dur",0.90),
 ("crew",60000,"xp",1.50),("drill2",180000,"exp",1.12),("auto2",675000,"rig",1.20),
 ("cargo2",525000,"exp",1.12)]

def xp_to_next(l): return 50*l**1.6
def level_from_xp(xp):
    l=1
    while xp>=xp_to_next(l): xp-=xp_to_next(l); l+=1
    return l

def simulate(profile, max_min=60*72):
    dt=0.25 # minutes
    t=0.0; credits=100.0; lifetime=0.0
    claim=0; ship=0; rigs=[0,0,0]; ups=set(); rep={r[0]:0 for r in REPEAT}
    xp={"mining":0.0,"piloting":0.0,"eng":0.0,"neg":0.0}
    marks={}; purchases=[]; last_purchase_t=0.0; max_gap_early=0.0
    def lv(k): return level_from_xp(xp[k])
    def exp_mult():
        m=SHIPS[ship][2]*(1+0.02*min(sum(rigs),25)) # survey +2%/rig cap+50%
        m*=(1+0.02*(lv("mining")-1))*(1+0.02*(lv("neg")-1))
        for uid,c,k,mult in UPGRADES:
            if uid in ups and k=="exp": m*=mult
        add=sum(mult*rep[uid] for uid,base,k,mult,cap in REPEAT if k in ("exp","both"))
        return m*(1+add)
    def rig_mult():
        m=CLAIMS[claim][4]*SHIPS[ship][4]*(1+0.02*(lv("eng")-1))
        for uid,c,k,mult in UPGRADES:
            if uid in ups and k=="rig": m*=mult
        add=sum(mult*rep[uid] for uid,base,k,mult,cap in REPEAT if k in ("rig","both"))
        return m*(1+add)
    def duration_min():
        d=SHIPS[ship][3]/60
        if "drives" in ups: d*=0.90
        d*=max(0.80,1-0.01*(lv("piloting")-1))
        return d
    def exp_rate(): # credits/min while active
        return CLAIMS[claim][3]*exp_mult()/duration_min()
    def rig_rate(): # credits/min
        return sum(rigs[i]*RIGS[i][2] for i in range(3))*60*rig_mult()
    def active_now():
        if profile=="active": return True
        if profile=="mixed": return (t%60)<15
        if profile in ("idle","idle_offline"): return t<3
        raise ValueError
    def offline_factor(): # rig income factor when not active
        if profile=="idle_offline": return 0.5
        if profile=="mixed": return 1.0 if active_now() else 0.5
        return 1.0
    def buy(cost,label):
        nonlocal credits,last_purchase_t,max_gap_early
        credits-=cost; purchases.append((round(t,1),label,int(cost)))
        if t<30: max_gap_early=max(max_gap_early,t-last_purchase_t)
        last_purchase_t=t
    while t<max_min:
        # --- purchases: greedy ROI, reserve for claim if <8min away ---
        if profile=="idle": check=(abs(t/15-round(t/15))<1e-9) or t<3
        elif profile=="idle_offline": check=(abs(t/480-round(t/480))<1e-9 and t>0) or t<3
        elif profile=="mixed": check=active_now()
        else: check=True
        if check:
            for _ in range(50):
                total_rate=rig_rate()+(exp_rate() if profile!="idle" else 0)
                # claim first if affordable+gate
                if claim<3 and credits>=CLAIMS[claim+1][1] and lv("mining")>=CLAIMS[claim+1][2]:
                    claim+=1; buy(CLAIMS[claim][1],f"claim:{CLAIMS[claim][0]}")
                    marks.setdefault(f"claim{claim+1}",t)
                    continue
                # reserve saving for next claim
                reserve=False
                if claim<3 and lv("mining")>=CLAIMS[claim+1][2]:
                    need=CLAIMS[claim+1][1]-credits
                    if 0<need and total_rate>0 and need/total_rate<2: reserve=True
                if reserve: break
                cands=[] # (payback_min, cost, label, action)
                for i,(nm,base,cps,req) in enumerate(RIGS):
                    if claim>=req:
                        cost=(300 if i==0 and rigs[0]==0 else base*1.15**(rigs[i]-(1 if i==0 else 0)))
                        gain=cps*60*rig_mult() + (exp_rate()*0.02/(1+0.02*min(sum(rigs),25)) if profile!="idle" and sum(rigs)<40 else 0)
                        cands.append((cost/gain,cost,f"rig:{nm}#{rigs[i]+1}",("rig",i)))
                if ship<3:
                    nm,cost,em,dur,rm=SHIPS[ship+1]
                    gain=0
                    if profile!="idle": gain+=exp_rate()*(em/SHIPS[ship][2]*(SHIPS[ship][3]/dur)-1)
                    gain+=rig_rate()*(rm/SHIPS[ship][4]-1)
                    if gain>0: cands.append((cost/gain,cost,f"ship:{nm}",("ship",None)))
                for uid,cost,k,mult in (UPGRADES if sum(rigs)>=1 else []):
                    if uid in ups: continue
                    if uid in ("drill2",) and "drill1" not in ups: continue
                    if uid=="cargo2" and "cargo1" not in ups: continue
                    if uid=="auto2" and "auto1" not in ups: continue
                    gain=0
                    if k=="exp" and profile!="idle": gain=exp_rate()*(mult-1)
                    elif k=="rig": gain=rig_rate()*(mult-1)
                    elif k=="dur" and profile!="idle": gain=exp_rate()*(1/mult-1)
                    elif k=="xp": gain=exp_rate()*0.02 if profile!="idle" else rig_rate()*0.02
                    if gain>0: cands.append((cost/gain,cost,f"up:{uid}",("up",uid)))
                for uid,base,k,mult,cap in (REPEAT if sum(rigs)>=1 else []):
                    if rep[uid]>=cap: continue
                    cost=base*1.15**rep[uid]; gain=0
                    cur_e=1+sum(m2*rep[u2] for u2,b2,k2,m2,c2 in REPEAT if k2 in ("exp","both"))
                    cur_r=1+sum(m2*rep[u2] for u2,b2,k2,m2,c2 in REPEAT if k2 in ("rig","both"))
                    if k in ("exp","both") and profile not in ("idle","idle_offline"): gain+=exp_rate()*mult/cur_e
                    if k in ("rig","both"): gain+=rig_rate()*offline_factor()*mult/cur_r
                    if gain>0: cands.append((cost/gain,cost,f"rep:{uid}#{rep[uid]+1}",("rep",uid)))
                cands=[c for c in cands if c[1]<=credits and c[0]<(480 if 'idle' in profile else 40)]
                if not cands: break
                cands.sort()
                payback,cost,label,(kind,arg)=cands[0]
                # don't buy a rig before first expedition completes in idle bootstrap? allow when affordable
                if kind=="rig":
                    rigs[arg]+=1; xp["eng"]+=10
                    if sum(rigs)==1 and "first_rig" not in marks: marks["first_rig"]=t
                elif kind=="ship": ship+=1
                elif kind=="rep": rep[arg]+=1
                else: ups.add(arg)
                buy(cost,label)
        # --- income ---
        act=active_now()
        gain=rig_rate()*offline_factor()*dt + (exp_rate()*dt if act else 0)
        credits+=gain; lifetime+=gain
        # --- XP ---
        xpm=1.5 if "crew" in ups else 1.0
        if act:
            exps=dt/duration_min()
            xp["mining"]+=50*exps*xpm; xp["piloting"]+=25*exps*xpm; xp["neg"]+=15*exps*xpm
        if sum(rigs)>0: # idle trickle, capped
            xp["mining"]+=min(0.5*sum(rigs),8)*dt*xpm
            xp["eng"]+=min(0.5*sum(rigs),8)*dt*xpm
        t+=dt
        if lifetime>=100000 and "100k" not in marks: marks["100k"]=t
        if lifetime>=1000000:
            marks["prestige"]=t; break
    return marks,purchases,dict(claim=CLAIMS[claim][0],ship=SHIPS[ship][0],rigs=rigs,
        levels={k:lv(k) for k in xp},lifetime=int(lifetime),credits=int(credits),
        exp_rate=int(exp_rate()),rig_rate=int(rig_rate()),max_gap_early=round(max_gap_early,1))

for p in ["active","mixed","idle","idle_offline"]:
    marks,purchases,state=simulate(p)
    print(f"\n== {p} ==")
    print("marks(min):",{k:round(v,1) for k,v in marks.items()})
    print("state:",state)
    print("purchases:",purchases[:40],"... total",len(purchases))

# per-unit ratio check
print("\nPer-unit exp/min vs single rig/min:")
for ci in range(4):
    print(CLAIMS[ci][0], "exp base/min",CLAIMS[ci][3], "rigs/min",[RIGS[i][2]*60*CLAIMS[ci][4] for i in range(3)])
print("XP cum to lvl:",{L:int(sum(xp_to_next(l) for l in range(1,L))) for L in range(2,12)})
print("shards at 1M:",int(math.sqrt(1000000/10000)))
