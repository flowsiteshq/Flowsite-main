"""Scene 09: fictional ending, luxury reveal, closure, and an accurate FlowSites call to action."""
import base64,subprocess,shutil,threading,tempfile,math
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont
from scene_one import run,FONT,BOLD
from scene_two import task
from gas_rebuild import prepclip,verify_audio
from home_rebuild import length
SHOTS=[
 ('mansion','mansion',4,False,'One year later in this fictional drama, Michael, the same older heavyset man now in a tailored navy suit, stands beside an orange supercar in front of his mansion with two stylish fully clothed adult women beside him. He exchanges a warm smile and a subtle turn of the head with his companions. Natural restrained movements, steady body proportions and car geometry, no sexual activity, no gestures, no speech, no camera cuts, no text.'),
 ('exwife','exwife',4,True,'Only the older Latina ex-wife is visible outside the mansion. She looks toward Michael offscreen in disbelief and says EXACTLY once, "Michael? Is that really you?" Mature American English female voice with subtle Latina accent, natural visible lip articulation synchronized with the line. No other voices, no music, no subtitles, no text, no gestures.'),
 ('response','michael',4,True,'Michael, same older heavyset man now neatly groomed in a tailored navy suit, looks calmly toward his ex-wife offscreen. He says EXACTLY once, "I wish you well. Please don’t come back." Visible synchronized mouth movement, quiet husky middle-aged American male voice, composed and dignified. The two fully clothed adult women behind him stay quietly in soft focus, no other voices, no subtitles or text, no gestures or music.'),
 ('handoff','handoff',4,False,'Michael calmly gives the already visible neat stack of paper bills to his ex-wife, who receives it with both hands. He slowly relaxes his arm and glances toward his two adult companions standing behind him. Realistic grip, maintain the same stack and hand anatomy, warm restrained cinematic moment, no aggression, no speech, no additional people, no cuts or text.'),
 ('door','door',4,False,'The ex-wife stands just outside the mansion holding the small stack of bills. The female housekeeper inside gently closes the front door while the ex-wife takes one small step back, stunned. Natural motion, correct door hinge motion, hands and props remain consistent. No physical contact or aggression, no dialogue, text, or sudden morphing.')
]
REFS={'mansion','exwife','michael','handoff','door'}
MUTEX=threading.Lock()
MASTER_DIR=Path('/tmp/flowsites-final-export')
MASTER_NAME='next-year-final-master.mp4'
def update(data,s):
    (data/'ending-status.txt').write_text(s);print('Ending: '+s,flush=True)
def reference(data,name):
    p=data/f'ending-ref-{name}.jpg'
    if not p.exists():raise RuntimeError('Missing reference '+name)
    return 'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()
def generate(api,data,shot):
    n,ref,dur,native,prompt=shot
    p=task(api,data,'ending-new-'+n,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':dur,'audio':native,'promptImage':reference(data,ref),'promptText':'Original cinematic mature stylized 3D animated film, vertical portrait, one continuous shot and exact reference characters. '+prompt,'negativePrompt':'nudity, sexual poses, violence, distorted anatomy, extra fingers, floating money, face morphing, frozen frames, subtitles, gibberish text, overlapping voices, music, camera cuts'},'mp4')
    if native:verify_audio(p)
    return p
def shots(api,data):
    data=Path(data)
    with MUTEX:
        try:
            if (data/'next-year-ending.mp4').exists():return
            if all((data/f'ending-new-{s[0]}.mp4').exists() for s in SHOTS):update(data,'Five shots ready for visual review');return
            if not all((data/f'ending-ref-{n}.jpg').exists() for n in REFS):return
            if shutil.disk_usage(data).free<24*1024*1024:raise RuntimeError('Insufficient storage for ending shots')
            update(data,'Rendering five final motion shots')
            with ThreadPoolExecutor(max_workers=3) as pool:
                for f in [pool.submit(generate,api,data,s) for s in SHOTS]:f.result()
            update(data,'Five shots ready for visual review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
def endcard(t):
    W,H=720,1280;im=Image.new('RGB',(W,H),'#10161e');d=ImageDraw.Draw(im)
    def tx(x,y,txt,size,color='#fff',bold=False):
        d.text((x,y),txt,font=ImageFont.truetype(BOLD if bold else FONT,size),fill=color,anchor='mm')
    def rr(x,y,w,h,r,fill):
        d.rounded_rectangle((x,y,x+w,y+h),r,fill=fill)
    # Original graphic, not a copy of a third-party advertisement.
    d.rectangle((0,0,W,10),fill='#f58b35')
    tx(360,112,'FLOWSITES',40,'#f58b35',True)
    tx(360,290,'NEXT YEAR',70,'#ffffff',True)
    tx(360,377,'STARTS TODAY.',52,'#ffffff',True)
    tx(360,518,'Get your business online.',32,'#c9d3de')
    rr(60,595,600,277,24,'#202b38')
    tx(360,651,'$0 WEBSITE BUILD',42,'#f58b35',True)
    tx(360,719,'START TODAY',43,'#ffffff',True)
    tx(360,780,'Hosting and maintenance required.',23,'#d1dae4')
    rr(60,917,600,91,20,'#f58b35')
    tx(360,962,'BOOK YOUR FREE CONSULTATION',26,'#151b22',True)
    tx(360,1090,'Fictional dramatization. Results vary.',22,'#aab7c4')
    tx(360,1129,'A website does not guarantee revenue or wealth.',17,'#aab7c4')
    rr(60,1192,600,7,3,'#2c3948')
    rr(60,1192,int(600*min(t/5,1)),7,3,'#f58b35')
    return im
def card_clip(work):
    p=work/'cta.mp4'
    args=['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','24','-i','pipe:0','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v:0','-map','1:a:0','-vf','scale=1080:1920,setsar=1,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-c:a','aac','-ar','48000','-ac','2','-b:a','160k','-t','5','-movflags','+faststart',str(p)]
    proc=subprocess.Popen(args,stdin=subprocess.PIPE)
    try:
        for k in range(120):proc.stdin.write(endcard(k/24).tobytes())
        proc.stdin.close()
        if proc.wait(timeout=120):raise RuntimeError('End card encoding failed')
    except Exception:
        if proc.poll() is None:proc.kill()
        raise
    return p
def assemble(data,options=None):
    data=Path(data)
    with MUTEX:
        try:
            final=data/'next-year-ending.mp4';MASTER_DIR.mkdir(exist_ok=True);master=MASTER_DIR/MASTER_NAME
            if master.exists() and final.exists():update(data,'Final film ready for review');return
            if not final.exists():
                update(data,'Assembling final scene and FlowSites end card')
                with tempfile.TemporaryDirectory(prefix='ending-edit-') as wd:
                    work=Path(wd);clips=[];total=5;options=options or {}
                    for n,ref,dur,native,prompt in SHOTS:
                        src=data/f'ending-new-{n}.mp4'
                        if not src.exists():raise RuntimeError('Missing shot '+n)
                        spec=options.get(n,{});start=max(0,float(spec.get('start',0)));end=min(dur,float(spec.get('end',dur)))
                        if end-start<1:raise RuntimeError('Clip duration too short')
                        if start or end!=dur:
                            trim=work/f'{n}-trim.mp4';run(['-ss',start,'-i',src,'-t',end-start,'-c:v','libx264','-preset','veryfast','-crf','19','-threads','2','-c:a','aac',trim]);src=trim
                        dur=end-start;total+=dur
                        p=prepclip(src,work/f'{n}.mp4',dur,native)
                        if spec.get('crop'):
                            q=work/f'{n}-crop.mp4';run(['-i',p,'-vf','crop=918:1632:81:0,scale=1080:1920,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',q]);p=q
                        if n=='mansion':
                            # Overlay elapsed fictional time on moving footage, not a separate still.
                            label=work/'year.txt';label.write_text('ONE YEAR LATER • DEBT PAID')
                            q=work/'mansion-time.mp4';run(['-i',p,'-vf',f"drawtext=fontfile={BOLD}:textfile={label}:fontcolor=white:fontsize=36:box=1:boxcolor=black@0.65:boxborderw=14:x=(w-tw)/2:y=120:enable='lt(t,2.5)'",'-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',q]);p=q
                        clips.append(p)
                    clips.append(card_clip(work));lst=work/'list.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
                    base=work/'base.mp4';run(['-f','concat','-safe','0','-i',lst,'-c','copy',base])
                    # Use original score without any new provider fees. Quiet under dialogue, a gentle fade into the CTA.
                    filt=f'[0:a]aresample=48000[n];[1:a]loudnorm=I=-27:LRA=7:TP=-3,volume=.48,afade=t=in:d=0.75,afade=t=out:st={max(1,total-2)}:d=2,aresample=48000[m];[n][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=.92[a]'
                    tmp=work/'ending.mp4'
                    run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',total,'-movflags','+faststart',tmp]);verify_audio(tmp)
                    if tmp.stat().st_size+2*1024*1024>shutil.disk_usage(data).free:raise RuntimeError('Storage insufficient for final scene export')
                    shutil.copyfile(tmp,final)
            # Preserve quality: use original individual scene exports, not repeatedly compressed review masters.
            update(data,'Building full-quality final master from nine verified scenes')
            parts=[data/n for n in ['motion-scene-1.mp4','next-year-gas-reshoot-reviewed.mp4','next-year-shop-reshoot-reviewed.mp4','next-year-anniversary-reshoot-reviewed.mp4','next-year-betrayal.mp4','next-year-no-home.mp4','next-year-hope.mp4','next-year-comeback.mp4','next-year-ending.mp4']]
            parts=[(MASTER_DIR/'price-free'/p.name) if (MASTER_DIR/'price-free'/p.name).exists() else p for p in parts]
            ds=[length(p) for p in parts]
            if any(abs(d-e)>2 for d,e in zip(ds[:8],[23,42,31.2,46,24,26,24,26])) or not 20<=ds[8]<=26:raise RuntimeError('Individual source duration validation failed')
            expected=sum(ds);tmp=MASTER_DIR/'master.part.mp4'
            print('Ending: verified component durations '+str(ds),flush=True)
            filters=[]
            for i in range(len(parts)):
                filters.append(f'[{i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=24,setpts=PTS-STARTPTS[v{i}]')
                filters.append(f'[{i}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a{i}]')
            filters.append(''.join(f'[v{i}][a{i}]' for i in range(len(parts)))+'concat=n=9:v=1:a=1[v][a]')
            subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error',*[arg for p in parts for arg in ('-i',str(p))],'-filter_complex',';'.join(filters),'-map','[v]','-map','[a]','-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(tmp)],check=True,timeout=600)
            if abs(length(tmp)-expected)>1:raise RuntimeError('Master duration verification failed')
            tmp.replace(master);verify_audio(master);update(data,'Final film ready for review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
