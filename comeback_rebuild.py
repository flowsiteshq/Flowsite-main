"""Scene 08: fictional business comeback, consultation and live website."""
import base64,subprocess,shutil,threading,math
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont
from scene_one import run,FONT,BOLD
from scene_two import task
from gas_rebuild import prepclip,verify_audio
from home_rebuild import length
from PIL import ImageOps
SHOTS=[
 ('call','call',4,True,'Only Michael, exact same older heavyset man in his hardware store holding smartphone at ear. His tired face shows cautious determination and he says EXACTLY once, "Yes. Let’s get started." Quiet husky middle-aged American male voice, visible lip articulation synchronized to the words, then a natural listening beat. No other voices, music, subtitles, screen text or gestures.'),
 ('crowd','crowd',6,False,'Wide cinematic view of the same hardware store now with three adult customers browsing and moving toward the checkout. Michael stands behind his counter and looks quietly surprised and pleased, naturally shifts his weight. Maintain every person’s consistent appearance, realistic walking and hands, stable shelves, no dialogue, no text, no camera cuts.'),
 ('sale','sale',4,False,'Michael and a single customer stand opposite one another at the checkout counter, a cardboard hardware box already resting on the counter. Both exchange a small genuine smile and nod, natural restrained motion, hands and box stable, no cash or object transfer, no speaking, no text, no camera cuts.'),
 ('smile','smile',4,True,'Only Michael, same older heavyset man now behind his hardware shop counter in warm daylight. He looks toward the offscreen customer with a genuine small relieved smile and says EXACTLY once in his quiet husky middle-aged American male voice, "They’re finally finding me." Natural visible lip articulation synchronized with words. No other voices, music, subtitles, text, exaggerated smile, or hand gestures.')
]
REFS={'crowd','sale','smile'}
MUTEX=threading.Lock()
def update(data,s):
    (data/'comeback-status.txt').write_text(s);print('Comeback: '+s,flush=True)
def reference(data,name):
    p=data/'shop-new-ref-phone.jpg' if name=='call' else data/f'comeback-ref-{name}.jpg'
    if not p.exists():raise RuntimeError('Missing reference '+name)
    return 'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()
def generate(api,data,shot):
    n,ref,dur,native,prompt=shot
    p=task(api,data,'comeback-new-'+n,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':dur,'audio':native,'promptImage':reference(data,ref),'promptText':'Cinematic mature stylized 3D animation, original character, vertical composition, one continuous shot. '+prompt,'negativePrompt':'distorted anatomy, extra fingers, floating phone, frozen frames, face changes, subtitles, gibberish text, overlapping voices, music, camera cuts'},'mp4')
    if native:verify_audio(p)
    return p
def shots(api,data):
    data=Path(data)
    with MUTEX:
        try:
            if (data/'next-year-comeback.mp4').exists():return
            if all((data/f'comeback-new-{s[0]}.mp4').exists() for s in SHOTS):update(data,'Four shots ready for visual review');return
            if not all((data/f'comeback-ref-{n}.jpg').exists() for n in REFS):return
            if shutil.disk_usage(data).free<55*1024*1024:raise RuntimeError('Insufficient studio storage for the next render')
            update(data,'Rendering four new motion shots')
            with ThreadPoolExecutor(max_workers=3) as pool:
                for f in [pool.submit(generate,api,data,s) for s in SHOTS]:f.result()
            update(data,'Four shots ready for visual review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
# All text is drawn in post-production. No generative text or simulated real user data.
def ui_frame(mode,t,data):
    W,H=720,1280;im=Image.new('RGB',(W,H),'#101720');d=ImageDraw.Draw(im)
    def tx(x,y,text,size=24,color='#f8fafc',bold=False,anchor=None):
        d.text((int(x),int(y)),text,font=ImageFont.truetype(BOLD if bold else FONT,size),fill=color,anchor=anchor)
    def rr(x,y,w,h,rad,fill,outline=None,width=1):
        d.rounded_rectangle((int(x),int(y),int(x+w),int(y+h)),rad,fill=fill,outline=outline,width=width)
    if mode=='site':
        tx(52,60,'FLOWSITES',24,'#f58b35',True);tx(52,111,'Your website is live.',43,'#ffffff',True)
        rr(46,202,628,946,28,'#f8fafc',outline='#49525c',width=2)
        rr(46,202,628,84,25,'#222b36');tx(76,244,'●  ●  ●',20,'#c5ced8',False,'lm')
        tx(360,244,'MICHAEL’S HARDWARE',22,'#ffffff',True,'mm')
        # User's original hardware-store artwork as a website hero photograph.
        src=data/'comeback-ref-crowd.jpg'
        if src.exists():
            hero=ImageOps.fit(Image.open(src).convert('RGB'),(570,408),centering=(.5,.16));im.paste(hero,(75,323))
        else:rr(75,323,570,408,18,'#26394a')
        tx(76,754,'MICHAEL’S HARDWARE',28,'#17212b',True)
        tx(76,804,'Tools, supplies and local service.',23,'#576577')
        rr(76,867,568,77,18,'#f58b35');tx(360,905,'Call the store',28,'#111820',True,'mm')
        tx(76,986,'Visit your neighborhood hardware shop.',21,'#253447')
        tx(360,1115,'Dramatized example website',19,'#657184',False,'mm')
        rr(52,1189,616,8,4,'#303b46');rr(52,1189,int(616*min(t/4,1)),8,4,'#f58b35')
    else:
        tx(360,96,'ONE WEEK LATER',35,'#f58b35',True,'mm')
        tx(360,161,'MICHAEL’S FICTIONAL STORY',22,'#b9c2cc',True,'mm')
        rr(54,238,612,768,28,'#1c2631',outline='#455263',width=2)
        tx(360,303,'Weekly customer transactions',29,'#e2e8f0',True,'mm')
        # 8 to 18 is precisely a 125% rise. The invented figures are clearly marked.
        p=min(t/1.6,1)
        v=round(8+10*p)
        tx(360,441,f'+{(v-8)*100//8}%',100,'#f58b35',True,'mm')
        tx(360,530,'MORE TRANSACTIONS',24,'#f1f5f9',True,'mm')
        for x,h,col,label in [(152,148,'#56697d','Before: 8'),(415,int(148+185*p),'#f58b35','After: '+str(v))]:
            rr(x,904-h,150,h,10,col);tx(x+75,944,label,25,'#e2e8f0',True,'mm')
        tx(360,1060,'Illustrative story • not actual customer data',20,'#aebccb',False,'mm')
        tx(360,1100,'Results vary; no increase is guaranteed.',21,'#aebccb',False,'mm')
        rr(52,1189,616,8,4,'#303b46');rr(52,1189,int(616*min(t/4,1)),8,4,'#f58b35')
    return im
def ui_clip(data,mode):
    p=data/f'comeback-tmp-ui-{mode}.mp4'
    args=['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','24','-i','pipe:0','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v:0','-map','1:a:0','-vf','scale=1080:1920,setsar=1,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-c:a','aac','-ar','48000','-ac','2','-b:a','160k','-t','4','-movflags','+faststart',str(p)]
    proc=subprocess.Popen(args,stdin=subprocess.PIPE)
    try:
        for k in range(96):proc.stdin.write(ui_frame(mode,k/24,data).tobytes())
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
            final=data/'next-year-comeback.mp4';combined=data/'next-year-active-eight-scenes.mp4'
            if combined.exists():update(data,'Scene 08 ready for review');return
            if not final.exists():
                update(data,'Assembling consultation, new website, customers and audio')
                options=options or {};clips={};total=8
                for n,ref,dur,native,prompt in SHOTS:
                    src=data/f'comeback-new-{n}.mp4'
                    if not src.exists():raise RuntimeError('Shot missing: '+n)
                    spec=options.get(n,{});start=max(0,float(spec.get('start',0)));end=min(dur,float(spec.get('end',dur)))
                    if end-start<1:raise RuntimeError('Clip duration too short')
                    if start or end!=dur:
                        trim=data/f'comeback-tmp-{n}-trim.mp4';run(['-ss',start,'-i',src,'-t',end-start,'-c:v','libx264','-preset','veryfast','-threads','2','-crf','19','-c:a','aac',trim]);src=trim
                    dur=end-start;total+=dur
                    p=prepclip(src,data/f'comeback-tmp-{n}.mp4',dur,native)
                    if spec.get('crop'):
                        q=data/f'comeback-tmp-{n}-crop.mp4';run(['-i',p,'-vf','crop=918:1632:81:0,scale=1080:1920,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',q]);p.unlink();p=q
                    clips[n]=p
                site=ui_clip(data,'site');metric=ui_clip(data,'metric')
                ordered=[clips['call'],site,clips['crowd'],clips['sale'],metric,clips['smile']]
                listing=data/'comeback-tmp-list.txt';listing.write_text('\n'.join("file '"+str(p)+"'" for p in ordered))
                base=data/'comeback-tmp-base.mp4';run(['-f','concat','-safe','0','-i',listing,'-c','copy',base])
                for p in ordered:p.unlink(missing_ok=True)
                # Existing original score and store ambience under native dialogue.
                filt=f'[0:a]aresample=48000[n];[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.44,afade=t=in:d=0.75,afade=t=out:st={max(1,total-1.5)}:d=1.5,aresample=48000[m];[2:a]loudnorm=I=-32:LRA=7:TP=-3,volume=.35,aresample=48000[r];[n][m][r]amix=inputs=3:duration=first:normalize=0,alimiter=limit=.92[a]'
                tmp=data/'comeback-final.part.mp4'
                run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-stream_loop','-1','-i',data/'shop-ambient.mp3','-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',total,'-movflags','+faststart',tmp])
                tmp.replace(final);verify_audio(final)
                for p in data.glob('comeback-tmp-*'):p.unlink(missing_ok=True)
            update(data,'Building verified eight-scene master')
            first=data/'next-year-active-seven-scenes.mp4'
            if not first.exists():raise RuntimeError('Verified preceding master unavailable')
            d1=length(first);d2=length(final)
            if not 214<=d1<=218 or not 20<=d2<=27:raise RuntimeError('Source duration validation failed')
            expected=d1+d2;tmp=data/'comeback-combined.part.mp4'
            if shutil.disk_usage(data).free<45*1024*1024:raise RuntimeError('Scene 08 exported; combined review master needs more studio storage')
            filters='[0:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v0];[0:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a0];[1:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v1];[1:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
            subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-i',str(first),'-i',str(final),'-filter_complex',filters,'-map','[v]','-map','[a]','-c:v','libx264','-crf','25','-maxrate','1500k','-bufsize','3000k','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(tmp)],check=True,timeout=360)
            if abs(length(tmp)-expected)>1:raise RuntimeError('Combined duration verification failed')
            tmp.replace(combined);verify_audio(combined);update(data,'Scene 08 ready for review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))

def post_review(data):
    """Correct the unapproved website insert; validate new files before replacing this scene's draft exports."""
    import tempfile
    data=Path(data);flag=data/'comeback-reviewed.flag'
    with MUTEX:
        if flag.exists():return
        scene=data/'next-year-comeback.mp4';master=data/'next-year-active-eight-scenes.mp4';previous=data/'next-year-active-seven-scenes.mp4'
        if not scene.exists() or not master.exists():return
        try:
            update(data,'Correcting website photo framing')
            site=ui_clip(data,'site')
            with tempfile.TemporaryDirectory(prefix='comeback-review-') as td:
                td=Path(td);fixed=td/'scene.mp4';combined=td/'master.mp4'
                dur=length(scene)
                filt='[0:v]trim=start=0:end=4.02,setpts=PTS-STARTPTS[v0];[1:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v1];[0:v]trim=start=8.02,setpts=PTS-STARTPTS[v2];[v0][v1][v2]concat=n=3:v=1:a=0[v]'
                run(['-i',scene,'-i',site,'-filter_complex',filt,'-map','[v]','-map','0:a','-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','copy','-t',dur,'-movflags','+faststart',fixed])
                if abs(length(fixed)-dur)>0.15:raise RuntimeError('Corrected scene duration mismatch')
                verify_audio(fixed)
                update(data,'Rebuilding the corrected eight-scene review master')
                expected=length(previous)+length(fixed)
                filt='[0:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v0];[0:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a0];[1:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v1];[1:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
                subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-i',str(previous),'-i',str(fixed),'-filter_complex',filt,'-map','[v]','-map','[a]','-c:v','libx264','-crf','25','-maxrate','1500k','-bufsize','3000k','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(combined)],check=True,timeout=360)
                if abs(length(combined)-expected)>1:raise RuntimeError('Master duration mismatch')
                verify_audio(combined)
                if fixed.stat().st_size+combined.stat().st_size > scene.stat().st_size+master.stat().st_size+shutil.disk_usage(data).free-2*1024*1024:raise RuntimeError('Not enough space for corrected draft')
                # Both new exports already verified in ephemeral storage; only replace this unapproved scene's draft outputs.
                shutil.copyfile(fixed,scene);shutil.copyfile(combined,master)
            site.unlink(missing_ok=True);flag.write_text('Website hero crop verified');update(data,'Scene 08 ready for review · website framing corrected')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
