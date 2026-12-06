"""Scene 06: fictional police encounter and first night in the car."""
import base64,subprocess,shutil,threading,os,random,math,struct,wave
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageOps
from scene_one import run
from scene_two import task
from gas_rebuild import prepclip,verify_audio
SHOTS=[
 ('arrival','police',4,False,'Calm cinematic exterior of a modest home at dusk. Uniformed officers on porch confer quietly with Michael, older heavyset husband. His wife remains in doorway watching, police cruiser parked at curb. Natural restrained movement, shifted weight, small head turns, no visible weapons, no physical contact, no speech or aggressive gestures.'),
 ('officer','officer',6,True,'Only the calm uniformed officer is visible, standing on the porch. He says EXACTLY once in a professional sympathetic middle-aged American male voice, "Sir, you are going to have to leave. You can’t stay here tonight." Natural visible lip articulation synchronized to each word. Remain calm and nonthreatening; no gestures, weapons, music, other voices, subtitles or text.'),
 ('plea','plea',6,True,'Only Michael, same older heavyset man, navy work shirt, gray stubble. His face drops in disbelief, then he says EXACTLY once in a weary husky American male voice, "But this is my house. Where am I supposed to go?" He is bewildered and hurt, not angry or threatening. Natural visible lips synchronized with spoken words, no other voices, no gestures, no music, no subtitles or text.'),
 ('leaving','leaving',4,False,'Michael stands on sidewalk with worn overnight duffel in one hand. He slowly walks a few steps toward the parked burgundy sedan and glances back toward his house in sadness. The officer stays back on the porch, no contact. Keep bag, joints, identity, car and house geometry stable, no talking, no cuts.'),
 ('car','car',6,False,'Inside the parked old burgundy sedan at night, Michael is sitting alone in his driver seat, worn blanket and duffel on passenger seat. Faint rain slides down the windows, he exhales and lowers gaze, leans back slightly, exhausted. Natural breathing, no driving, no speech, subtle camera push, stable anatomy and props. No text or cuts.')
]
REFS={'police','officer','plea','leaving','car'}
MUTEX=threading.Lock()
def update(data,s):
    (data/'home-status.txt').write_text(s)
    print('Home loss: '+s,flush=True)
def reference(data,name):
    src=data/f'home-ref-{name}.jpg'
    if not src.exists():raise RuntimeError('Missing reference '+name)
    return 'data:image/jpeg;base64,'+base64.b64encode(src.read_bytes()).decode()
def generate(api,data,shot):
    n,ref,dur,native,prompt=shot
    p=task(api,data,'home-new-'+n,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':dur,'audio':native,'promptImage':reference(data,ref),'promptText':'Original cinematic mature stylized 3D animated drama, vertical portrait, one continuous shot, maintain reference identity and exact clothing. '+prompt,'negativePrompt':'nudity, sexual activity, sexual poses, violence, distorted anatomy, extra fingers, morphing, frozen frame, camera cuts, subtitles, gibberish text, overlapping voices, music'},'mp4')
    if native:verify_audio(p)
    return p
def length(p):
    return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(p)]).decode().strip())
def shots(api,data):
    data=Path(data)
    with MUTEX:
        try:
            if (data/'next-year-no-home.mp4').exists():return
            if all((data/f'home-new-{s[0]}.mp4').exists() for s in SHOTS):
                update(data,'Five shots ready for visual review');return
            if not all((data/f'home-ref-{n}.jpg').exists() for n in REFS):return
            if shutil.disk_usage(data).free<120*1024*1024:raise RuntimeError('Insufficient space for new shots')
            update(data,'Rendering five new motion shots')
            with ThreadPoolExecutor(max_workers=3) as pool:
                for f in [pool.submit(generate,api,data,s) for s in SHOTS]:f.result()
            update(data,'Five shots ready for visual review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
def rain(path,duration=6):
    # Low filtered noise and scattered droplets, original procedural sound design.
    rng=random.Random(17015);rate=24000;v=0.;buf=bytearray()
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,rate,0,'NONE','not compressed'))
        for i in range(int(rate*duration)):
            t=i/rate
            v=.92*v+.08*rng.uniform(-1,1)
            gust=.7+.3*math.sin(t*1.3)
            edge=min(1,t/.4,(duration-t)/.35)
            x=.19*v*gust*max(0,edge)
            buf.extend(struct.pack('<h',int(max(-1,min(1,x))*32767)))
        f.writeframes(buf)
def assemble(data,options=None):
    data=Path(data)
    with MUTEX:
        try:
            final=data/'next-year-no-home.mp4'
            combined=data/'next-year-active-six-scenes.mp4'
            if combined.exists():update(data,'Scene 06 ready for review');return
            if not final.exists():
                update(data,'Assembling approved motion shots and audio')
                clips=[];total=0
                options=options or {}
                for n,ref,dur,native,prompt in SHOTS:
                    src=data/f'home-new-{n}.mp4'
                    if not src.exists():raise RuntimeError('Shot missing: '+n)
                    spec=options.get(n,{})
                    start=max(0,float(spec.get('start',0)))
                    end=min(dur,float(spec.get('end',dur)))
                    if end-start<1:raise RuntimeError('Clip duration too short')
                    trim=data/f'home-tmp-{n}-trim.mp4'
                    if start or end!=dur:
                        run(['-ss',start,'-i',src,'-t',end-start,'-c:v','libx264','-preset','veryfast','-crf','19','-threads','2','-c:a','aac',trim]);src=trim
                    dur=end-start;total+=dur
                    target=data/f'home-tmp-{n}.mp4'
                    prepclip(src,target,dur,native)
                    if spec.get('crop'):
                        crop=data/f'home-tmp-{n}-crop.mp4'
                        run(['-i',target,'-vf','crop=918:1632:81:0,scale=1080:1920,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',crop]);target.unlink();target=crop
                    clips.append(target)
                l=data/'home-tmp-list.txt';l.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
                base=data/'home-tmp-base.mp4'
                run(['-f','concat','-safe','0','-i',l,'-c','copy',base])
                for p in clips:p.unlink(missing_ok=True)
                rainfile=data/'home-tmp-rain.wav';car_secs=float((options.get('car') or {}).get('end',6))-float((options.get('car') or {}).get('start',0));rain(rainfile,car_secs)
                rain_start=int((total-car_secs)*1000)
                filt=f'[0:a]aresample=48000[n];[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.45,afade=t=in:d=0.75,afade=t=out:st={max(1,total-1.5)}:d=1.5,aresample=48000[m];[2:a]loudnorm=I=-32:LRA=7:TP=-3,volume=.38,aresample=48000[r];[3:a]aresample=48000,volume=.8,adelay={rain_start}:all=1[rain];[n][m][r][rain]amix=inputs=4:duration=first:normalize=0,alimiter=limit=.92[a]'
                tmp=data/'home-final.part.mp4'
                run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-stream_loop','-1','-i',data/'gas-ambience.mp3','-i',rainfile,'-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',total,'-movflags','+faststart',tmp])
                tmp.replace(final);verify_audio(final)
                for p in data.glob('home-tmp-*'):p.unlink(missing_ok=True)
            update(data,'Building verified six-scene master')
            first=data/'next-year-active-five-scenes.mp4'
            if not first.exists():raise RuntimeError('Verified previous master unavailable')
            d1=length(first);d2=length(final)
            if not 164<=d1<=168 or not 20<=d2<=27:raise RuntimeError('Source duration validation failed')
            expected=d1+d2
            tmp=data/'home-combined.part.mp4'
            filters='[0:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v0];[0:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a0];[1:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v1];[1:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
            subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-i',str(first),'-i',str(final),'-filter_complex',filters,'-map','[v]','-map','[a]','-c:v','libx264','-crf','22','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(tmp)],check=True,timeout=360)
            if abs(length(tmp)-expected)>1:raise RuntimeError('Combined duration verification failed')
            tmp.replace(combined);verify_audio(combined);update(data,'Scene 06 ready for review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
