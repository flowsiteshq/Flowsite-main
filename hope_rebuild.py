"""Scene 07: prayer, discovery of FlowSites, and a fictional consultation booking."""
import base64,subprocess,shutil,threading,math
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont
from scene_one import run,FONT,BOLD
from scene_two import task
from gas_rebuild import prepclip,verify_audio
from home_rebuild import rain,length
SHOTS=[
 ('prayer','prayer',8,True,'Only Michael, exact same older heavyset man in his parked burgundy sedan at night, rain on window, eyes closed or lowered, hands still loosely clasped in lap. Quiet sincere prayer: say EXACTLY once in weary husky middle-aged American English, "God, I don’t know what to do anymore. Please show me a way." Natural restrained lip articulation synchronized to spoken words, then quiet breath. No other voices, no music, no subtitles, no text, no gestures, no dramatic camera movement.'),
 ('scroll','phone',4,False,'Michael looks at the smartphone angled toward him in his parked car. He makes one small natural thumb scroll and his expression shifts from exhaustion to curiosity. He does not speak. Keep his phone, hands, face, cabin and clothing consistent. Screen remains angled away from camera, no readable text, no cuts or driving.'),
 ('hope','phone',4,True,'Only Michael, same older heavyset man in the parked car, holding his phone naturally. His tired eyes brighten very slightly with cautious hope as he says EXACTLY once, "A free website? Maybe this is my chance." Quiet, weary husky middle-aged American male voice, clear visible lip articulation synchronized to the words. No other voices, music, subtitles, screen text, changes of hands or props.')
]
REFS={'prayer','phone'}
MUTEX=threading.Lock()
def update(data,s):
    (data/'hope-status.txt').write_text(s);print('Hope: '+s,flush=True)
def reference(data,name):
    p=data/f'hope-ref-{name}.jpg'
    if not p.exists():raise RuntimeError('Missing reference '+name)
    return 'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()
def generate(api,data,shot):
    n,ref,dur,native,prompt=shot
    p=task(api,data,'hope-new-'+n,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':dur,'audio':native,'promptImage':reference(data,ref),'promptText':'Cinematic mature stylized 3D animation, original character, vertical composition, one continuous shot. '+prompt,'negativePrompt':'distorted anatomy, extra fingers, floating phone, frozen frames, face changes, subtitles, gibberish text, overlapping voices, music, camera cuts'},'mp4')
    if native:verify_audio(p)
    return p
def shots(api,data):
    data=Path(data)
    with MUTEX:
        try:
            if (data/'next-year-hope.mp4').exists():return
            if all((data/f'hope-new-{s[0]}.mp4').exists() for s in SHOTS):update(data,'Three shots ready for visual review');return
            if not all((data/f'hope-ref-{n}.jpg').exists() for n in REFS):return
            if shutil.disk_usage(data).free<100*1024*1024:raise RuntimeError('Insufficient studio storage for the next render')
            update(data,'Rendering three new motion shots')
            with ThreadPoolExecutor(max_workers=3) as pool:
                for f in [pool.submit(generate,api,data,s) for s in SHOTS]:f.result()
            update(data,'Three shots ready for visual review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
# All text is drawn in post-production. No generative text or simulated real user data.
def ui_frame(mode,t):
    W,H=720,1280;im=Image.new('RGB',(W,H),'#0e141d');d=ImageDraw.Draw(im)
    def tx(x,y,text,size=24,color='#f8fafc',bold=False,anchor=None):
        d.text((int(x),int(y)),text,font=ImageFont.truetype(BOLD if bold else FONT,size),fill=color,anchor=anchor)
    def rr(x,y,w,h,rad,fill,outline=None,width=1):
        d.rounded_rectangle((int(x),int(y),int(x+w),int(y+h)),rad,fill=fill,outline=outline,width=width)
    def button(y,text,active=False):
        rr(84,y,552,72,20,'#df681b' if active else '#f58b35')
        tx(360,y+36,text,29,'#11151b',True,'mm')
    # Phone-screen style frame, animated progress and scroll, not an AI-generated still.
    rr(28,24,664,1232,52,'#151c28',outline='#46515f',width=3)
    rr(50,48,620,1184,39,'#f6f7f9')
    tx(83,76,'9:47',24,'#293442',True);tx(638,76,'LTE  ▰',22,'#293442',True,'ra')
    d.line((65,112,655,112),fill='#d3d9dd',width=2)
    if mode=='ad':
        tx(83,144,'Explore',38,'#141c26',True)
        d.ellipse((603,148,625,170),outline='#657181',width=3);d.line((623,168,636,181),fill='#657181',width=3)
        # Glide the ad up slightly then settle, with a moving orange interaction rail.
        shift=int(46*(1-min(t/4,1)))
        y=236+shift
        rr(74,y,572,826,26,'#ffffff',outline='#dce0e6',width=2)
        rr(94,y+24,56,56,14,'#111820')
        tx(122,y+51,'F',32,'#f58b35',True,'mm')
        tx(167,y+24,'FlowSites',30,'#15202b',True);tx(167,y+61,'Sponsored',20,'#647184')
        rr(94,y+104,532,500,24,'#141b25')
        tx(119,y+132,'YOUR NEXT CUSTOMER',20,'#ff9b54',True)
        tx(119,y+168,'IS LOOKING FOR YOU.',20,'#ff9b54',True)
        tx(119,y+233,'FREE',76,'#ffffff',True)
        tx(119,y+326,'WEBSITE BUILD',42,'#ffffff',True)
        tx(119,y+406,'$0 setup',36,'#f58b35',True)
        tx(119,y+467,'Hosting and maintenance required.',22,'#d5dce4',False)
        tx(119,y+635,'Get online. Get discovered.',26,'#15202b',True)
        tx(119,y+674,'Book a free consultation today.',22,'#576577')
        button(y+729,'Get my free website',t>3.15)
        if t>3.15:
            q=1+int(9*abs(math.sin((t-3.15)*5)))
            d.ellipse((360-20-q,y+764-20-q,360+20+q,y+764+20+q),outline='#ffffff',width=3)
    else:
        tx(83,146,'FlowSites',39,'#111820',True);tx(86,195,'Free website consultation',24,'#657184')
        y=269
        rr(76,y,568,795,28,'white',outline='#dce0e6',width=2)
        if t<2.05:
            tx(360,y+38,'Book your call',37,'#141c26',True,'ma')
            tx(360,y+100,'Tell us a little about your business.',22,'#657184',False,'ma')
            for i,(lab,val) in enumerate([('Name','Michael'),('Business','Neighborhood hardware store'),('Consultation','Tomorrow • 10:00 AM')]):
                yy=y+183+i*132;tx(105,yy,lab,20,'#576577',True);rr(101,yy+38,518,66,14,'#edf0f3');tx(121,yy+57,val,24,'#141c26')
            button(y+672,'Confirm my call',t>1.35)
            if t>1.35:
                r=18+round(8*abs(math.sin(t*8)));d.ellipse((360-r,y+708-r,360+r,y+708+r),outline='white',width=3)
        else:
            z=min(1,(t-2.05)/.3);r=int(56+5*math.sin(t*3))
            d.ellipse((360-r,y+160-r,360+r,y+160+r),fill='#1e8e5c')
            d.line((335,y+162,353,y+180,387,y+145),fill='white',width=10,joint='curve')
            tx(360,y+242,'You’re booked!',43,'#141c26',True,'ma')
            tx(360,y+310,'Your consultation is confirmed.',24,'#576577',False,'ma')
            rr(102,y+390,516,142,16,'#f1f4f7')
            tx(126,y+416,'Tomorrow • 10:00 AM',29,'#141c26',True)
            tx(126,y+465,'Free website consultation',23,'#576577')
            button(y+672,'Done',False)
    # Footer progress is always moving, avoiding a static frozen screen.
    rr(96,1122,528,5,3,'#dce0e6')
    d.rounded_rectangle((96,1122,96+int(528*min(t/4,1)),1127),3, fill='#ef7e30')
    tx(360,1171,'Dramatized screen',18,'#768192',False,'mm')
    rr(268,1203,184,8,4,'#222a32')
    return im
def ui_clip(data,mode):
    p=data/f'hope-tmp-ui-{mode}.mp4'
    args=['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','24','-i','pipe:0','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v:0','-map','1:a:0','-vf','scale=1080:1920,setsar=1,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-c:a','aac','-ar','48000','-ac','2','-b:a','160k','-t','4','-movflags','+faststart',str(p)]
    proc=subprocess.Popen(args,stdin=subprocess.PIPE)
    try:
        for k in range(96):proc.stdin.write(ui_frame(mode,k/24).tobytes())
        proc.stdin.close()
        if proc.wait(timeout=120):raise RuntimeError('Phone insert encoding failed')
    except Exception:
        if proc.poll() is None:proc.kill()
        raise
    return p
def assemble(data,options=None):
    data=Path(data)
    with MUTEX:
        try:
            final=data/'next-year-hope.mp4';combined=data/'next-year-active-seven-scenes.mp4'
            if combined.exists():update(data,'Scene 07 ready for review');return
            if not final.exists():
                update(data,'Assembling prayer, FlowSites phone inserts and audio')
                options=options or {};clips={};total=8
                for n,ref,dur,native,prompt in SHOTS:
                    src=data/f'hope-new-{n}.mp4'
                    if not src.exists():raise RuntimeError('Shot missing: '+n)
                    spec=options.get(n,{});start=max(0,float(spec.get('start',0)));end=min(dur,float(spec.get('end',dur)))
                    if end-start<1:raise RuntimeError('Clip duration too short')
                    if start or end!=dur:
                        trim=data/f'hope-tmp-{n}-trim.mp4';run(['-ss',start,'-i',src,'-t',end-start,'-c:v','libx264','-preset','veryfast','-threads','2','-crf','19','-c:a','aac',trim]);src=trim
                    dur=end-start;total+=dur
                    p=prepclip(src,data/f'hope-tmp-{n}.mp4',dur,native)
                    if spec.get('crop'):
                        q=data/f'hope-tmp-{n}-crop.mp4';run(['-i',p,'-vf','crop=918:1632:81:0,scale=1080:1920,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',q]);p.unlink();p=q
                    clips[n]=p
                ad=ui_clip(data,'ad');booking=ui_clip(data,'book')
                ordered=[clips['prayer'],clips['scroll'],ad,clips['hope'],booking]
                listing=data/'hope-tmp-list.txt';listing.write_text('\n'.join("file '"+str(p)+"'" for p in ordered))
                base=data/'hope-tmp-base.mp4';run(['-f','concat','-safe','0','-i',listing,'-c','copy',base])
                for p in ordered:p.unlink(missing_ok=True)
                rainfile=data/'hope-tmp-rain.wav';rain(rainfile,total)
                # Keep the existing dramatic score under native voices; open a warm, hopeful beat late.
                filt=f'[0:a]aresample=48000[n];[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.44,afade=t=in:d=0.75,afade=t=out:st={max(1,total-1.5)}:d=1.5,aresample=48000[m];[2:a]aresample=48000,volume=.55[r];[n][m][r]amix=inputs=3:duration=first:normalize=0,alimiter=limit=.92[a]'
                tmp=data/'hope-final.part.mp4'
                run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-i',rainfile,'-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',total,'-movflags','+faststart',tmp])
                tmp.replace(final);verify_audio(final)
                for p in data.glob('hope-tmp-*'):p.unlink(missing_ok=True)
            update(data,'Building verified seven-scene master')
            first=data/'next-year-active-six-scenes.mp4'
            if not first.exists():raise RuntimeError('Verified preceding master unavailable')
            d1=length(first);d2=length(final)
            if not 190<=d1<=194 or not 19<=d2<=25:raise RuntimeError('Source duration validation failed')
            expected=d1+d2;tmp=data/'hope-combined.part.mp4'
            filters='[0:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v0];[0:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a0];[1:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v1];[1:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
            subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-i',str(first),'-i',str(final),'-filter_complex',filters,'-map','[v]','-map','[a]','-c:v','libx264','-crf','23','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(tmp)],check=True,timeout=360)
            if abs(length(tmp)-expected)>1:raise RuntimeError('Combined duration verification failed')
            tmp.replace(combined);verify_audio(combined);update(data,'Scene 07 ready for review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))

def preview(data):
    """Export the completed footage and exact screen inserts without requesting any paid renders."""
    data=Path(data)
    with MUTEX:
        try:
            out=data/'next-year-hope-preview.mp4'
            if out.exists() or not (data/'hope-new-scroll.mp4').exists():return
            clips=[prepclip(data/'hope-new-scroll.mp4',data/'hope-tmp-preview-scroll.mp4',4,False),ui_clip(data,'ad'),ui_clip(data,'book')]
            listing=data/'hope-tmp-preview-list.txt';listing.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
            base=data/'hope-tmp-preview-base.mp4';run(['-f','concat','-safe','0','-i',listing,'-c','copy',base])
            tmp=data/'hope-preview.part.mp4'
            filt='[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.55,afade=t=in:d=0.75,afade=t=out:st=10.5:d=1.5,aresample=48000[a]'
            run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t','12','-movflags','+faststart',tmp]);tmp.replace(out);verify_audio(out)
            for p in data.glob('hope-tmp-*'):p.unlink(missing_ok=True)
            print('Hope: Credit-blocked preview ready',flush=True)
        except Exception as e:print('Hope: Preview failed '+type(e).__name__,flush=True)

def resume(api,data):
    """Only re-submit explicitly credit-rejected requests, never accepted task IDs."""
    import json,time
    data=Path(data)
    with MUTEX:
        status=data/'hope-status.txt'
        if not status.exists() or 'not have enough credits' not in status.read_text().lower():return
        for name in ('prayer','hope'):
            marker=data/f'hope-new-{name}.task'
            if marker.exists() and not json.loads(marker.read_text()).get('id'):
                marker.rename(data/f'hope-new-{name}.credit-rejected-{time.time_ns()}.task')
        update(data,'Resuming the two previously credit-rejected shots')
    shots(api,data)
