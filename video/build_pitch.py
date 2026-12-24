#!/usr/bin/env python3
"""Build Sentinel Mixnet Guardian pitch video locally.
Voice: ffmpeg libflite (slt). Visuals: PIL frames piped to ffmpeg.
All numbers from README.md / evidence/routing-report*.md / last-run.json (23 Dec 2026).
IPs shown masked (last octet) in video; full IPs remain in evidence report.
"""
import json, math, os, re, subprocess, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "video", "pitch.mp4")
TMP = "/tmp/sentinel-pitch"
os.makedirs(TMP, exist_ok=True)
W, H, FPS = 1280, 720, 20
PAUSE = 0.5

# display narration (captions/script) ; tts = spoken form fed to flite
SECTIONS = [
 dict(id="hook", label="01 · HOOK", title="Your agent phones home",
   display="Your agent phones home on every check. An RPC call here, a source lookup there, a price request every few seconds. Each one tells a third party your IP address, what you are checking, and exactly when you act. For a wallet, that is not metadata. That is a map.",
   tts="Your agent phones home on every check. An R P C call here, a source lookup there, a price request every few seconds. Each one tells a third party your I P address, what you are checking, and exactly when you act. For a wallet, that is not metadata. That is a map.",
   visual="Wallet node leaking animated packets to RPC / Sourcify / Price API; IP + timing exposed badges."),
 dict(id="problem", label="02 · PROBLEM", title="Clearnet maps you",
   display="BNB Chain wallets and AI agents verify constantly: contract calls, source verification, token prices. By default, all of it goes over clearnet. Anyone watching the destination, or the network, can link holdings, watchlists, and timing back to you. There is no network-privacy layer by default. So we built one that cannot be bypassed.",
   tts="B N B Chain wallets and A I agents verify constantly: contract calls, source verification, token prices. By default, all of it goes over clearnet. Anyone watching the destination, or the network, can link holdings, watchlists, and timing back to you. There is no network privacy layer by default. So we built one that cannot be bypassed.",
   visual="Holdings / Watchlist / Timing leak cards stagger in with growing exposure bars."),
 dict(id="solution", label="03 · SOLUTION", title="Fail-closed, by construction",
   display="Sentinel Mixnet Guardian is a fail-closed guardian for BNB Chain wallets, built for the Nym track. Six product flows — eth_call, Sourcify, price, balance, Transfer logs, gas price — go through the Nym mixnet with mix-fetch. F1 echo is proof, not product. There is no clearnet code path for product flows; the baseline IP is cached, and the exit IP is proven, then re-proven every three flows.",
   tts="Sentinel Mixnet Guardian is a fail-closed guardian for B N B Chain wallets, built for the Nym track. Six product flows, eth call, Sourcify, price, balance, Transfer logs, gas price, go through the Nym mixnet with mix fetch. F one echo is proof, not product. There is no clearnet code path for product flows; the baseline I P is cached, and the exit I P is proven, then re-proven every three flows.",
   visual="Architecture: Guardian -> animated Nym mix nodes -> destinations; F2-F7 chips appear (F1 = proof)."),
 dict(id="demo", label="04 · LIVE DEMO", title="Live runs — INCONCLUSIVE, then ALLOW",
   display="Two live runs. 23 December, default target: baseline from cache, exit IP proven and re-proven, name and Sourcify cross-check pass — but zero balance and zero Transfer logs. Empty evidence is INCONCLUSIVE, never a pass, and the wallet hook refused. 24 December, funded active target APEX: all six checks conclusively pass, productClearnet zero. Verdict: ALLOW — and the hook released a real BSC testnet read, chain 97, exit zero.",
   tts="Two live runs. 23 December, default target: baseline from cache, exit I P proven and re-proven, name and Sourcify cross-check pass, but zero balance and zero Transfer logs. Empty evidence is inconclusive, never a pass, and the wallet hook refused. 24 December, funded active target APEX: all six checks conclusively pass, product clearnet zero. Verdict: ALLOW, and the hook released a real B S C testnet read, chain ninety seven, exit zero.",
   visual="Terminal typing the real 24 Dec ALLOW run lines; ALLOW stamp at the end. IPs masked in video."),
 dict(id="failclosed", label="05 · FAIL-CLOSED", title="Break the tunnel? BLOCK.",
   display="Now the differentiator. Break the tunnel, or let the proof time out, and the guardian BLOCKs. In our fail-closed tests, blocked attempts produced zero product clearnet requests, and the agent recovered on the next proven tunnel. Bypass is impossible by construction, not by policy, because there is simply nowhere else for the code to go.",
   tts="Now the differentiator. Break the tunnel, or let the proof time out, and the guardian blocks. In our fail-closed tests, blocked attempts produced zero product clearnet requests, and the agent recovered on the next proven tunnel. Bypass is impossible by construction, not by policy, because there is simply nowhere else for the code to go.",
   visual="Tunnel snaps, red BLOCK stamp scales in, productClearnet counter pinned at 0."),
 dict(id="evidence", label="06 · EVIDENCE", title="Measured, not promised",
   display="The evidence is measured, not promised, and reproducible: clone it, run the thirteen tests, run the demo, and the evidence files rewrite themselves from your run. Six of six product flows via mixnet. Twenty of twenty stability requests: p50 0.90 seconds, p95 9.11. Three of three gateways, exit IP different, eth_call byte-identical. F5 to F7 spike: five of five each.",
   tts="The evidence is measured, not promised, and reproducible: clone it, run the thirteen tests, run the demo, and the evidence files rewrite themselves from your run. Six of six product flows via mixnet. Twenty of twenty stability requests: p fifty, zero point nine zero seconds, p ninety five, nine point one one. Three of three gateways, exit I P different, eth call byte identical. F five to F seven spike: five of five each.",
   visual="Count-up 6/6, 20/20, 3/3; animated p50/p95 latency bars; byte-identical badge."),
 dict(id="caveats", label="07 · CAVEATS + CLOSE", title="Honest caveats",
   display="Honest caveats. The entry gateway is pinned per session, with rotation across three gateways, so it sees our IP and timing. First requests took six to thirteen seconds; warm requests, about 0.6 to 1.1. Proof timed out once in six in the spike rerun, and the agent blocked, as designed. It is read-only: it never signs. Sentinel Mixnet Guardian: privacy you can verify, or it does not run.",
   tts="Honest caveats. The entry gateway is pinned per session, with rotation across three gateways, so it sees our I P and timing. First requests took six to thirteen seconds; warm requests, about zero point six to one point one. Proof timed out once in six in the spike rerun, and the agent blocked, as designed. It is read only: it never signs. Sentinel Mixnet Guardian: privacy you can verify, or it does not run.",
   visual="Three caveat cards, then closing tagline panel."),
]

# ---------- audio ----------
def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        print("FAILED:", " ".join(map(str, cmd))); print(r.stderr[-3000:]); sys.exit(1)
    return r

def duration(path):
    r = run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",path])
    return float(r.stdout.strip())

for i, s in enumerate(SECTIONS):
    tf = f"{TMP}/tts{i}.txt"; open(tf,"w").write(s["tts"])
    wav = f"{TMP}/voice{i}.wav"
    run(["ffmpeg","-y","-hide_banner","-loglevel","error","-f","lavfi",
         "-i", f"flite=textfile={tf}:voice=slt",
         "-af","aresample=44100,atempo=1.06,volume=1.4", wav])
    s["audio"] = duration(wav); s["dur"] = s["audio"] + PAUSE
    print(i, s["id"], round(s["audio"],2), "words", len(s["display"].split()))

total = sum(s["dur"] for s in SECTIONS)
starts, acc = [], 0.0
for s in SECTIONS:
    starts.append(acc); acc += s["dur"]
print("TOTAL", round(total,2))

# concat audio with pauses
inputs, filt = [], []
for i, s in enumerate(SECTIONS):
    inputs += ["-i", f"{TMP}/voice{i}.wav"]
    inputs += ["-f","lavfi","-t",str(PAUSE),"-i","anullsrc=r=44100:cl=mono"]
    filt.append(f"[{2*i}:a][{2*i+1}:a]")
run(["ffmpeg","-y","-hide_banner","-loglevel","error", *inputs,
     "-filter_complex", "".join(filt)+f"concat=n={2*len(SECTIONS)}:v=0:a=1,loudnorm=I=-16:TP=-1.5[a]",
     "-map","[a]", f"{TMP}/narration.wav"])
print("narration", round(duration(f'{TMP}/narration.wav'),2))

# ---------- script doc (actual timings) ----------
def ts(x): return f"{int(x//60)}:{int(x%60):02d}"
lines = ["# Sentinel Mixnet Guardian — Pitch Script", "",
 f"Target ~2:30 · Actual rendered duration **{ts(total)}** ({total:.1f} s) · English · 1280×720",
 "Voice: local ffmpeg libflite (`slt`) in `video/pitch.mp4`; captions burned in, sentence-timed.",
 "Numbers: README.md + `evidence/routing-report.md` + `evidence/routing-report-v0.md` + `evidence/last-run.json` + `evidence/spike-f5f7.md` + `evidence/gated-action-transcript.txt` (23 Dec 2026). IPs are masked (last octet) on screen; full IPs stay in the evidence report.",
 "TTS note: the voice input spells out symbols only (eth_call→“eth call”, $445.29→“445 dollars 29”, p50→“p fifty”); narration below is the exact intended wording.", ""]
for s, st in zip(SECTIONS, starts):
    lines += [f"## {s['label'].title()} — {ts(st)}–{ts(st+s['dur'])}", "",
              f"**On screen:** {s['visual']}", "",
              f"**Narration:** “{s['display']}”", ""]
lines += ["## Evidence index (every number spoken)", "",
 "- 6/6 product flows via mixnet, productClearnet 0. Default target live INCONCLUSIVE 23 Dec (4P/2I/0F, empty F5/F6, hook refused); funded active APEX target live ALLOW 24 Dec (6P/0I/0F, F5 0.0001 BNB, F6 1 log/200 blocks): `evidence/routing-report.md`, `evidence/last-run.json`, `evidence/last-run-transcript.txt`.",
 "- Gated hook released BSC testnet read on ALLOW (chainId=97, exit 0, executed 1), machine-generated: `evidence/gated-action-transcript.txt` via `scripts/gated-transcript.mjs`.",
 "- F5-F7 spike n=5, 5/5 each: `evidence/spike-f5f7.md`.",
 "- 20/20 stability, p50 0.90 s, p95 9.11 s; 3/3 gateways, exit IP differs, eth_call byte-identical 3/3: README measured evidence + `evidence/routing-report-v0.md`.",
 "- Caveats: pinned entry gateway + 3-gateway rotation; first request 6–13 s, warm ~0.6–1.1 s; proof timeout 1/6 → BLOCK; read-only, never signs: README honest limitations.", ""]
open(os.path.join(ROOT,"docs","PITCH-SCRIPT.md"),"w").write("\n".join(lines))
json.dump({"total":total,"starts":starts,"sections":[{k:s[k] for k in ("id","audio","dur")} for s in SECTIONS]},
          open(f"{TMP}/timing.json","w"), indent=1)

# ---------- visuals ----------
BG=(8,13,28); PANEL=(16,24,46); PANEL2=(21,32,60); INK=(235,240,255); MUT=(150,165,200)
YEL=(240,185,11); TEAL=(0,229,192); RED=(255,82,82); GRN=(46,230,140); LINE=(52,68,110)
FD="/usr/share/fonts/truetype/dejavu/"; FL="/usr/share/fonts/truetype/liberation/"
def font(name,size): return ImageFont.truetype(name,size)
F = {
 "h1":font(FD+"DejaVuSans-Bold.ttf",54), "h2":font(FD+"DejaVuSans-Bold.ttf",40),
 "big":font(FD+"DejaVuSans-Bold.ttf",92), "num":font(FD+"DejaVuSans-Bold.ttf",64),
 "body":font(FL+"LiberationSans-Regular.ttf",27), "bodys":font(FL+"LiberationSans-Regular.ttf",23),
 "bold":font(FL+"LiberationSans-Bold.ttf",27), "bolds":font(FL+"LiberationSans-Bold.ttf",23),
 "mono":font(FD+"DejaVuSansMono.ttf",25), "monob":font(FD+"DejaVuSansMono-Bold.ttf",25),
 "cap":font(FL+"LiberationSans-Bold.ttf",28), "caps":font(FL+"LiberationSans-Bold.ttf",23), "small":font(FL+"LiberationSans-Bold.ttf",19),
}
# static background: vertical gradient + dot grid + glow blobs
bg = Image.new("RGB",(W,H),BG); px = bg.load()
for y in range(H):
    t=y/H
    for x in range(0,W,4):
        c=(int(8+10*t),int(13+12*t),int(28+22*t))
        for dx in range(4): px[x+dx,y]=c
d=ImageDraw.Draw(bg,"RGBA")
for gx in range(40,W,56):
    for gy in range(40,H,56): d.ellipse([gx,gy,gx+3,gy+3],fill=(90,120,190,70))
for cx,cy,r,col in [(1120,90,260,(240,185,11,9)),(120,600,300,(0,229,192,8))]:
    for rr in range(r,0,-6): d.ellipse([cx-rr,cy-rr,cx+rr,cy+rr],fill=col)

def rr(d,box,r,fill=None,outline=None,width=1):
    x0,y0,x1,y1=box
    x1=max(x1,x0+2*r+2); y1=max(y1,y0+2*r+2)
    d.rounded_rectangle([x0,y0,x1,y1],radius=r,fill=fill,outline=outline,width=width)
def txt(d,xy,s,f,fill=INK,anchor="la"): d.text(xy,s,font=f,fill=fill,anchor=anchor)
def tw(d,s,f): return d.textlength(s,font=f)
def ease(p): p=max(0,min(1,p)); return 1-(1-p)**3
def stag(p,start,span=0.22): return ease((p-start)/span)

def packets(d,p1,p2,t,n=3,col=TEAL,r=6,speed=0.45):
    for i in range(n):
        u=((t*speed)+i/n)%1.0
        x=p1[0]+(p2[0]-p1[0])*u; y=p1[1]+(p2[1]-p1[1])*u - math.sin(u*math.pi)*26
        d.ellipse([x-r,y-r,x+r,y+r],fill=col)
        d.ellipse([x-r*2,y-r*2,x+r*2,y+r*2],outline=col+(90,) if len(col)==3 else col,width=2)

def node(d,cx,cy,w,h,label,sub,col):
    rr(d,[cx-w//2,cy-h//2,cx+w//2,cy+h//2],16,fill=PANEL2,outline=col,width=3)
    txt(d,(cx,cy-16),label,F["bold"],INK,"ma"); txt(d,(cx,cy+16),sub,F["bodys"],MUT,"ma")

def shield(d,cx,cy,s,col=TEAL):
    pts=[(cx,cy-s),(cx+s*0.78,cy-s*0.62),(cx+s*0.78,cy+s*0.25),(cx,cy+s),(cx-s*0.78,cy+s*0.25),(cx-s*0.78,cy-s*0.62)]
    d.polygon(pts,fill=(10,40,38),outline=col,width=4)
    d.line([(cx-s*0.38,cy),(cx-s*0.08,cy+s*0.34),(cx+s*0.42,cy-s*0.34)],fill=col,width=7,joint="curve")

TERM = [
 ("$ WATCH_TARGET=0xC2d2…AAAA npm run demo", INK),
 ("baseline IP   [local cache, 0 clearnet]", MUT),
 ("mixnet exit   194.238.24.xxx  proven=true  proofs: 3", TEAL),
 ("F2 eth_call   name() = \"APEX\"          pass", INK),
 ("F3 Sourcify   exact_match + name check  pass", INK),
 ("F4 price      WBNB = $453.69           pass", INK),
 ("F5 balance    0.0001 BNB               pass", INK),
 ("F6 logs       1 Transfer / 200 blocks  pass", INK),
 ("counts        productClearnet: 0   6P / 0I / 0F", YEL),
 ("VERDICT: ALLOW — hook executed chainId=97", GRN),
]

def scene(d, idx, t, dur):
    p = t/dur
    s = SECTIONS[idx]
    # header
    txt(d,(56,34),"SENTINEL MIXNET GUARDIAN",F["small"],YEL)
    txt(d,(W-56,34),s["label"],F["small"],TEAL,"ra")
    title="Sentinel Mixnet Guardian" if (idx==6 and p>0.74) else s["title"]
    txt(d,(56,66),title,F["h2"],INK)
    d.line([(56,122),(180,122)],fill=YEL,width=5)

    if idx==0:
        node(d,250,350,300,130,"WALLET / AGENT","checks everything",RED)
        for i,(lab,sub) in enumerate([("BSC RPC","eth_call"),("Sourcify","source lookup"),("Price API","WBNB / USDT")]):
            cy=215+i*125
            d.line([(405,350),(880,cy)],fill=(120,60,70),width=3)
            packets(d,(405,350),(880,cy),t,3,RED,5,0.5)
            node(d,1010,cy,260,96,lab,sub,RED)
        pulse=1+0.12*math.sin(t*5)
        d.ellipse([250-95*pulse,350-95*pulse,250+95*pulse,350+95*pulse],outline=RED,width=3)
        for i,lab in enumerate(["IP exposed","timing exposed","watchlist exposed"]):
            a=stag(p,0.25+i*0.2); x=150+i*330
            rr(d,[x,540,x+300,592],26,fill=(70,18,28) if a>0 else PANEL,outline=RED,width=2)
            txt(d,(x+150,554),lab,F["bolds"],INK if a>0.4 else MUT,"ma")
    elif idx==1:
        cards=[("HOLDINGS","which contracts you call"),("WATCHLIST","what you are about to do"),("TIMING","exactly when you act")]
        for i,(lab,sub) in enumerate(cards):
            a=stag(p,0.08+i*0.22); x=70+i*400; y=210-int(26*(1-a))
            rr(d,[x,y,x+360,y+250],20,fill=PANEL,outline=RED if a>0.5 else LINE,width=3)
            txt(d,(x+180,y+36),lab,F["bold"],RED if a>0.5 else MUT,"ma")
            txt(d,(x+180,y+86),sub,F["bodys"],MUT,"ma")
            rr(d,[x+36,y+170,x+324,y+196],13,fill=(40,30,50))
            if a>0: rr(d,[x+36,y+170,x+36+288*a,y+196],13,fill=RED)
            txt(d,(x+180,y+212),"leaked on clearnet",F["bodys"],MUT,"ma")
        a=stag(p,0.72)
        if a>0:
            rr(d,[240,505,1040,568],16,fill=(70,18,28),outline=RED,width=2)
            txt(d,(640,522),"No network-privacy layer by default",F["bold"],INK,"ma")
    elif idx==2:
        node(d,215,340,290,140,"GUARDIAN","fail-closed agent",YEL)
        shield(d,215,470,42)
        mids=[(520,240),(640,360),(520,480)]
        prev=(365,340)
        for i,(mx,my) in enumerate(mids):
            d.line([prev,(mx,my)],fill=LINE,width=3); packets(d,prev,(mx,my),t,2,TEAL,5,0.6)
            d.ellipse([mx-46,my-46,mx+46,my+46],fill=PANEL2,outline=TEAL,width=3)
            txt(d,(mx,my-14),f"MIX {i+1}",F["bolds"],TEAL,"ma"); prev=(mx,my)
        d.line([prev,(900,340)],fill=LINE,width=3); packets(d,prev,(900,340),t,3,TEAL,5,0.6)
        node(d,1045,340,270,140,"DESTINATIONS","see exit IP only",TEAL)
        txt(d,(640,150),"NYM MIXNET · mix-fetch",F["bolds"],TEAL,"ma")
        for i,lab in enumerate(["F2 eth_call","F3 Sourcify","F4 price","F5 balance","F6 logs","F7 gas"]):
            a=stag(p,0.3+i*0.09); x=70+i*192
            rr(d,[x,545,x+178,597],26,fill=(8,52,46) if a>0 else PANEL,outline=TEAL,width=2)
            txt(d,(x+89,559),lab,F["bolds"],INK if a>0.4 else MUT,"ma")
    elif idx==3:
        rr(d,[90,150,1190,590],18,fill=(6,10,20),outline=LINE,width=3)
        for i,col in enumerate([RED,YEL,GRN]): d.ellipse([118+i*34,172,138+i*34,192],fill=col)
        txt(d,(640,168),"sentinel — live ALLOW run, 24 Dec 2026",F["bodys"],MUT,"ma")
        # typing: reveal lines by progress, chars within current line
        total_chars=sum(len(l[0]) for l in TERM)
        shown=int(ease(min(1,p/0.92))*total_chars); acc=0
        for i,(line,col) in enumerate(TERM):
            y=215+i*38
            if shown<=acc: break
            part=line[:shown-acc]
            f=F["monob"] if i in (0,8,9) else F["mono"]
            if i==9 and p>0.9:
                rr(d,[120,y-6,820,y+42],10,fill=(8,60,38),outline=GRN,width=2)
            txt(d,(130,y),part,f,col)
            if shown-acc < len(line) and int(t*2)%2==0:
                cx=130+tw(d,part,f); d.rectangle([cx+4,y+4,cx+16,y+30],fill=TEAL)
            acc+=len(line)
    elif idx==4:
        node(d,230,330,300,130,"GUARDIAN","proof failed / tunnel down",YEL)
        node(d,1050,330,300,130,"DESTINATIONS","never contacted",MUT)
        # broken line
        d.line([(390,330),(585,330)],fill=RED,width=5); d.line([(695,330),(895,330)],fill=(90,90,110),width=5)
        a=stag(p,0.12,0.18); s_ = 0.6+0.4*a
        cx,cy=640,330
        d.line([(cx-42*s_,cy-42*s_),(cx+42*s_,cy+42*s_)],fill=RED,width=12)
        d.line([(cx+42*s_,cy-42*s_),(cx-42*s_,cy+42*s_)],fill=RED,width=12)
        if p>0.3:
            a2=stag(p,0.3,0.15); bw,bh=460*a2,120*a2
            rr(d,[640-bw/2,455,640+bw/2,455+bh],16,fill=(90,14,24),outline=RED,width=4)
            if a2>0.7: txt(d,(640,478),"BLOCK",F["num"],INK,"ma")
        txt(d,(230,470),"productClearnet: 0",F["bold"],GRN,"ma")
        txt(d,(1050,470),"no clearnet fallback",F["bold"],MUT,"ma")
        txt(d,(640,150),"bypass impossible by construction",F["bolds"],RED,"ma")
    elif idx==5:
        stats=[("6/6","product flows via mixnet",6),("20/20","stability requests",20),("3/3","gateways · exit IP differs",3)]
        for i,(num,lab,top) in enumerate(stats):
            a=stag(p,0.05+i*0.18); x=70+i*400
            rr(d,[x,175,x+360,360],20,fill=PANEL,outline=TEAL,width=3)
            shown=int(round(top*a))
            txt(d,(x+180,205),f"{shown}/{top}",F["num"],TEAL,"ma")
            txt(d,(x+180,300),lab,F["bodys"],MUT,"ma")
        # latency bars (log-ish visual scale, labelled exact)
        txt(d,(90,405),"Stability latency",F["bold"],INK)
        for i,(lab,val,frac) in enumerate([("p50  0.90 s",0.90,0.099),("p95  9.11 s",9.11,1.0)]):
            y=455+i*58; a=stag(p,0.45+i*0.15)
            txt(d,(90,y),lab,F["mono"],INK)
            rr(d,[300,y+2,1080,y+30],14,fill=(34,44,74))
            if a>0: rr(d,[300,y+2,300+780*frac*a,y+30],14,fill=YEL if i else TEAL)
        a=stag(p,0.78)
        if a>0:
            rr(d,[330,575,950,600+22],22,fill=(8,52,46),outline=GRN,width=2)
            txt(d,(640,582),"eth_call byte-identical to clearnet · 3/3",F["bolds"],INK,"ma")
    elif idx==6:
        if p<0.74:
            cards=[("PINNED GATEWAY","per session, rotation over 3\ngateways — sees IP + timing"),
                   ("FIRST REQUEST SLOW","6–13 s first hit\nwarm ~0.6–1.1 s"),
                   ("PROOF TIMEOUT 1/6","spike rerun → BLOCK\nnever a clearnet fallback")]
            for i,(lab,sub) in enumerate(cards):
                a=stag(p,0.05+i*0.2); x=70+i*400; y=200-int(24*(1-a))
                rr(d,[x,y,x+360,y+240],20,fill=PANEL,outline=YEL,width=3)
                txt(d,(x+180,y+34),lab,F["bolds"],YEL,"ma")
                for j,ln in enumerate(sub.split("\n")):
                    txt(d,(x+180,y+100+j*38),ln,F["bodys"],INK,"ma")
            txt(d,(640,505),"Read-only — it never signs or sends transactions.",F["bold"],MUT,"ma")
        else:
            a=stag(p,0.74,0.14)
            shield(d,640,265,64)
            txt(d,(640,355),"Privacy you can verify,",F["h1"],INK,"ma")
            txt(d,(640,420),"or it doesn't run.",F["h1"],YEL,"ma")
            txt(d,(640,510),"Sentinel Mixnet Guardian · BNB Privacy Hackathon · Nym track",F["bold"],TEAL,"ma")
            txt(d,(640,552),"npm run demo  ·  evidence/routing-report.md",F["mono"],MUT,"ma")

def captions(d, idx, t):
    s=SECTIONS[idx]
    sents=re.split(r'(?<=[.!?])\s+', s["display"])
    weights=[len(x) for x in sents]; tot=sum(weights)
    u=min(0.999, t/max(0.1,s["audio"])); acc=0; cur=sents[-1]
    for sent,w in zip(sents,weights):
        if u < (acc+w)/tot: cur=sent; break
        acc+=w
    if len(cur)>118:
        lines=textwrap.wrap(cur, width=80)[:2]; cf=F["caps"]; lh=30
    else:
        lines=textwrap.wrap(cur, width=62)[:2]; cf=F["cap"]; lh=36
    rr(d,[70,622,1210,706],16,fill=(0,0,0),outline=(70,85,130),width=2)
    y=664-(len(lines)*lh)//2+2
    for ln in lines:
        txt(d,(640,y),ln,cf,INK,"ma"); y+=lh

# ---------- render ----------
proc = subprocess.Popen(
 ["ffmpeg","-y","-hide_banner","-loglevel","error",
  "-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
  "-i",f"{TMP}/narration.wav",
  "-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p",
  "-c:a","aac","-b:a","128k","-shortest","-movflags","+faststart",OUT],
 stdin=subprocess.PIPE)
nframes=int(total*FPS)
for fr in range(nframes):
    gt=fr/FPS
    idx=max(i for i,st in enumerate(starts) if gt>=st)
    lt=gt-starts[idx]
    img=bg.copy(); d=ImageDraw.Draw(img,"RGBA")
    # global progress
    d.rectangle([0,0,W,6],fill=(30,42,74)); d.rectangle([0,0,W*gt/total,6],fill=YEL)
    scene(d,idx,lt,SECTIONS[idx]["dur"])
    captions(d,idx,lt)
    proc.stdin.write(img.tobytes())
    if fr%400==0: print("frame",fr,"/",nframes,flush=True)
proc.stdin.close(); proc.wait()
print("done",OUT,round(duration(OUT),2))
