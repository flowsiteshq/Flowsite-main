"""Opening sequence: precise screen graphics, original sound design, and clip assembly."""
import math, wave, struct, subprocess, time
from pathlib import Path
from PIL import Image, ImageOps, ImageFilter, ImageDraw, ImageFont
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
W,H=720,1280
def run(args):
    subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error',*map(str,args)],check=True,timeout=180)
def draw_screen(data,stage):
    ref=Image.open(data/'reference.jpg').convert('RGB')
    bg=ImageOps.fit(ref,(W,H)).filter(ImageFilter.GaussianBlur(32))
    bg=Image.blend(bg,Image.new('RGB',(W,H),(4,9,20)),.74)
    d=ImageDraw.Draw(bg)
    def tx(x,y,s,size=25,color='#e7edf8',bold=False,anchor=None):
        d.text((x,y),s,font=ImageFont.truetype(BOLD if bold else FONT,size),fill=color,anchor=anchor)
    d.rounded_rectangle((54,128,666,1157),radius=72,fill='#080a0e',outline='#333c4b',width=5)
    d.rounded_rectangle((70,145,650,1140),radius=60,fill='#121b2a')
    d.rounded_rectangle((286,155,434,185),15,fill='#080a0e')
    tx(108,210,'3:17 AM',24,bold=True);tx(612,210,'▰',24,anchor='ra')
    tx(106,280,'Everyday checking',31,bold=True)
    tx(108,334,'Available balance',23,'#a3b1c4')
    balances=['$42.95','$12.96','$2.97','−$67.00']
    tx(360,417,balances[stage],65,'#f5f7fb' if stage<3 else '#ff7575',True,'mm')
    d.line((108,494,614,494),fill='#334155',width=2)
    tx(108,526,'Recent automatic payments',21,'#a3b1c4',True)
    rows=[('Business software','−$29.99'),('Cloud storage','−$9.99'),('Internet subscription','−$69.97')]
    if stage==0:
        tx(360,740,'Waiting for transactions…',23,'#a3b1c4',False,'mm')
    for i,(name,amount) in enumerate(rows[:stage]):
        y=578+i*118
        d.rounded_rectangle((101,y,619,y+98),18,fill='#23334a' if i==stage-1 else '#192638')
        tx(119,y+17,name,24,bold=True)
        tx(119,y+57,'Automatic payment',19,'#a3b1c4')
        tx(602,y+57,amount,23,'#ff9999',True,'ra')
    if stage:
        d.rounded_rectangle((101,965,619,1050),18,fill='#3a2631' if stage==3 else '#20394d')
        tx(360,1007,'OVERDRAWN' if stage==3 else 'PAYMENT PROCESSED',25,'#ff9999' if stage==3 else '#d8e8f8',True,'mm')
    d.rounded_rectangle((270,1108,450,1114),3,fill='#9ba7b7')
    return bg
def bank_insert(data):
    outputs=[]
    for i,duration in enumerate([3,3,3,4]):
        pic=data/f's1-bank-{i}.png'; out=data/f's1-bank-{i}.mp4'
        draw_screen(data,i).save(pic)
        run(['-loop','1','-i',pic,'-vf',"scale=1440:2560,zoompan=z='min(zoom+0.00025,1.025)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=24,format=yuv420p",'-t',duration,'-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-an',out])
        outputs.append(out)
    return outputs
def normalize(src,out):
    run(['-i',src,'-vf','scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,setsar=1,format=yuv420p','-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',out])
def sound(out,seconds):
    rate=22050;n=int(seconds*rate);events=[3.1,8,11,14]
    with wave.open(str(out),'wb') as f:
        f.setparams((1,2,rate,n,'NONE','not compressed'))
        buf=bytearray()
        for i in range(n):
            t=i/rate
            v=.018*math.sin(2*math.pi*54*t)+.008*math.sin(2*math.pi*108*t)*(0.75+.25*math.sin(t*2))
            for at in events:
                e=t-at
                if 0<=e<.28:v+=.15*math.sin(2*math.pi*146*e)*math.sin(math.pi*e/.28)**2
            v*=min(1,t/.2,(seconds-t)/.4)
            buf.extend(struct.pack('<h',int(max(-1,min(1,v))*32767)))
        f.writeframes(buf)
def assemble(data,first_input="opening-test.mp4",reaction_input="scene1-reaction.mp4",output="next-year-opening.mp4"):
    data=Path(data); first=data/'s1-first-normalized.mp4'; reaction=data/'s1-reaction-normalized.mp4'
    normalize(data/first_input,first)
    normalize(data/reaction_input,reaction)
    segments=[first,*bank_insert(data),reaction]
    # Using a deterministic concat order; all streams have equal dimensions + fps.
    lst=data/'s1-list.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in segments))
    wav=data/'s1-roomtone.wav';sound(wav,30)
    target=data/'next-year-opening.part.mp4'
    run(['-f','concat','-safe','0','-i',lst,'-i',wav,'-map','0:v','-map','1:a','-shortest','-c:v','copy','-c:a','aac','-b:a','96k','-movflags','+faststart',target])
    target.replace(data/output)
    for p in [first,reaction,lst,wav,*[data/f's1-bank-{i}.{ext}' for i in range(4) for ext in ('png','mp4')]]:
        p.unlink(missing_ok=True)
    print('NEXT YEAR opening sequence rendered: '+output,flush=True)
