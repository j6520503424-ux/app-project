import wave, struct, math, random
SR=44100; DUR=26.0; N=int(SR*DUR)
buf=[0.0]*N
random.seed(7)
def add(t0, dur, f):
    i0=int(t0*SR)
    for i in range(int(dur*SR)):
        j=i0+i
        if 0<=j<N: buf[j]+=f(i/SR)
def env(t,a,d): return min(1,t/a) if t<a else math.exp(-(t-a)/d)
# 배경 비트 (120bpm, 아주 작게)
for b in range(int(DUR*2)):
    t0=b*0.5
    if t0>25.2: break
    add(t0,0.25,lambda t:0.22*math.sin(2*math.pi*(55+60*math.exp(-t*30))*t)*math.exp(-t*14))
    if b%2: add(t0+0.25,0.05,lambda t:0.04*(random.random()*2-1)*math.exp(-t*80))
# 1. 번호표 기계 (드르륵) + 딩
add(0.15,1.3,lambda t:0.10*(random.random()*2-1)*(0.6+0.4*math.sin(2*math.pi*38*t))*env(t,0.05,2)*(1 if t<1.25 else 0))
add(1.55,0.9,lambda t:0.25*(math.sin(2*math.pi*1318*t)+0.5*math.sin(2*math.pi*2637*t))*math.exp(-t*5))
# 2. 타일 10자리 뿅
for i in range(6):
    add(3.6+0.25+i*0.12,0.12,lambda t,i=i:0.14*math.sin(2*math.pi*(600+i*80+900*t)*t)*math.exp(-t*30))
# 3. 줄 긋기(쉭) → 3.2% 쿵 → 항목 톡
add(8.4+1.0,0.35,lambda t:0.10*(random.random()*2-1)*math.sin(math.pi*min(1,t/0.35)))
add(8.4+1.4,0.6,lambda t:0.5*math.sin(2*math.pi*(70+90*math.exp(-t*20))*t)*math.exp(-t*7))
add(8.4+1.4,0.5,lambda t:0.15*(math.sin(2*math.pi*880*t))*math.exp(-t*8))
for i in range(5):
    add(8.4+2.8+i*0.5,0.08,lambda t:0.12*math.sin(2*math.pi*1200*t)*math.exp(-t*45))
# 4. 장면 바뀜 (휙)
for t0 in (3.45,8.25,16.25,20.45):
    add(t0,0.35,lambda t:0.06*(random.random()*2-1)*math.sin(math.pi*t/0.35))
# 5. 번호표 10장 톡톡 + 마무리 차임
for i in range(10):
    add(20.6+0.5+i*0.09,0.07,lambda t,i=i:0.12*math.sin(2*math.pi*(700+i*60)*t)*math.exp(-t*50))
for k,f in enumerate((1046.5,1318.5,1568.0)):
    add(22.2+k*0.09,1.8,lambda t,f=f:0.12*math.sin(2*math.pi*f*t)*math.exp(-t*2.2))
# 끝 1초 페이드
for j in range(N):
    t=j/SR
    if t>DUR-1.0: buf[j]*= (DUR-t)/1.0
peak=max(abs(x) for x in buf) or 1
w=wave.open('sfx-ticket.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
w.writeframes(b''.join(struct.pack('<h',int(max(-1,min(1,x/peak*0.8))*32000)) for x in buf)); w.close()
print('ok')
