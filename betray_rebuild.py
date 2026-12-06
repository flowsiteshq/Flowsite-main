"""Scene 05: the discovery of an affair, presented without explicit imagery."""
import base64,subprocess,shutil,threading,os
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageOps
from scene_one import run
from scene_two import task
from gas_rebuild import prepclip,verify_audio
SHOTS=[
 ('arrival','arrival',4,False,'Michael has just arrived home earlier than usual; he walks slowly from the front door toward the hallway, stops and looks toward a sound from the bedroom. Continuous cinematic shot, natural movement, no speaking, preserve his older heavyset build, gray stubble, navy work shirt and jeans, stable hall geometry.'),
 ('reveal','reveal',4,False,'A non-explicit dramatic discovery. The fully dressed older wife and fully dressed sanitation worker in a reflective yellow safety vest sit side by side on the edge of a rumpled bed. Both turn toward the doorway with startled embarrassed expressions, subtly move apart while staying seated, no intimate activity or physical contact, no dialogue, no body transformations, stable camera.'),
 ('confrontation','shock',6,True,'The only visible speaker is the older heavyset man Michael in the hallway. He looks toward the bedroom with shocked, hurt eyes and says EXACTLY once in quiet, stunned American English, "What are you doing? In our own home?" Natural and restrained, husky middle-aged American male voice, synchronized visible lips articulating each word. He looks betrayed rather than threatening. Keep his hands out of shot, no second voice, no music, no subtitles or other text.'),
 ('call','phone',6,True,'Only the older Latina wife is visible in the hallway, holding her black smartphone naturally to her ear. She says EXACTLY once in a defensive, anxious mature American English female voice with subtle Latina accent, "I need the police. My husband threatened me. Please hurry." Natural visible synchronized lip articulation, no other voice, no dialogue from the phone, no music, no subtitles or text. The phone remains in the same hand at her ear.'),
 ('reaction','shock',4,False,'Close-up of Michael in the hallway. He stares in disbelieving silence as his wife makes an offscreen phone call. His jaw tightens, then his gaze falls, shoulders sink; he breathes and blinks naturally. He does not speak or move threateningly. Keep face, navy shirt, and hallway stable, no extra people, no text.')
]
REFS={'arrival','reveal','shock','phone'}
MUTEX=threading.Lock()
def update(data,s):
    (data/'betray-status.txt').write_text(s)
    print('Betrayal: '+s,flush=True)
def reference(data,name):
    src=data/f'betray-ref-{name}.jpg'
    if not src.exists():raise RuntimeError('Missing reference '+name)
    return 'data:image/jpeg;base64,'+base64.b64encode(src.read_bytes()).decode()
def generate(api,data,shot):
    n,ref,dur,native,prompt=shot
    p=task(api,data,'betray-new-'+n,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':dur,'audio':native,'promptImage':reference(data,ref),'promptText':'Original cinematic mature stylized 3D animated drama, vertical portrait, one continuous shot, maintain reference identity and exact clothing. '+prompt,'negativePrompt':'nudity, sexual activity, sexual poses, violence, distorted anatomy, extra fingers, morphing, frozen frame, camera cuts, subtitles, gibberish text, overlapping voices, music'},'mp4')
    if native:verify_audio(p)
    return p
def length(p):
    return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(p)]).decode().strip())
def shots(api,data):
    data=Path(data)
    with MUTEX:
        try:
            if (data/'next-year-betrayal.mp4').exists():return
            if all((data/f'betray-new-{s[0]}.mp4').exists() for s in SHOTS):
                update(data,'Five shots ready for visual review');return
            if not all((data/f'betray-ref-{n}.jpg').exists() for n in REFS):return
            if shutil.disk_usage(data).free<100*1024*1024:raise RuntimeError('Insufficient space for new shots')
            update(data,'Rendering five new motion shots')
            with ThreadPoolExecutor(max_workers=3) as pool:
                for f in [pool.submit(generate,api,data,s) for s in SHOTS]:f.result()
            update(data,'Five shots ready for visual review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
def assemble(data,options=None):
    data=Path(data)
    with MUTEX:
        try:
            final=data/'next-year-betrayal.mp4'
            combined=data/'next-year-active-five-scenes.mp4'
            if combined.exists():update(data,'Scene 05 ready for review');return
            if not final.exists():
                update(data,'Assembling approved motion shots and audio')
                clips=[];total=0
                options=options or {}
                for n,ref,dur,native,prompt in SHOTS:
                    src=data/f'betray-new-{n}.mp4'
                    if not src.exists():raise RuntimeError('Shot missing: '+n)
                    spec=options.get(n,{})
                    start=max(0,float(spec.get('start',0)))
                    end=min(dur,float(spec.get('end',dur)))
                    if end-start<1:raise RuntimeError('Clip duration too short')
                    trim=data/f'betray-tmp-{n}-trim.mp4'
                    if start or end!=dur:
                        run(['-ss',start,'-i',src,'-t',end-start,'-c:v','libx264','-preset','veryfast','-crf','19','-threads','2','-c:a','aac',trim]);src=trim
                    dur=end-start;total+=dur
                    target=data/f'betray-tmp-{n}.mp4'
                    prepclip(src,target,dur,native)
                    if spec.get('crop'):
                        crop=data/f'betray-tmp-{n}-crop.mp4'
                        run(['-i',target,'-vf','crop=918:1632:81:0,scale=1080:1920,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',crop]);target.unlink();target=crop
                    clips.append(target)
                l=data/'betray-tmp-list.txt';l.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
                base=data/'betray-tmp-base.mp4'
                run(['-f','concat','-safe','0','-i',l,'-c','copy',base])
                for p in clips:p.unlink(missing_ok=True)
                filt=f'[0:a]aresample=48000[n];[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.45,afade=t=in:d=0.75,afade=t=out:st={max(1,total-1.5)}:d=1.5,aresample=48000[m];[2:a]loudnorm=I=-32:LRA=7:TP=-3,volume=.38,aresample=48000[r];[n][m][r]amix=inputs=3:duration=first:normalize=0,alimiter=limit=.92[a]'
                tmp=data/'betray-final.part.mp4'
                run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-stream_loop','-1','-i',data/'ann-room.mp3','-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',total,'-movflags','+faststart',tmp])
                tmp.replace(final);verify_audio(final)
                for p in data.glob('betray-tmp-*'):p.unlink(missing_ok=True)
            update(data,'Building verified five-scene master')
            first=data/'next-year-active-four-scenes-verified.mp4'
            if not first.exists():raise RuntimeError('Verified previous master unavailable')
            d1=length(first);d2=length(final)
            if not 140<=d1<=145 or not 18<=d2<=25:raise RuntimeError('Source duration validation failed')
            expected=d1+d2
            tmp=data/'betray-combined.part.mp4'
            filters='[0:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v0];[0:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a0];[1:v]fps=24,setsar=1,setpts=PTS-STARTPTS[v1];[1:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
            subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-i',str(first),'-i',str(final),'-filter_complex',filters,'-map','[v]','-map','[a]','-c:v','libx264','-crf','22','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(tmp)],check=True,timeout=360)
            if abs(length(tmp)-expected)>1:raise RuntimeError('Combined duration verification failed')
            tmp.replace(combined);verify_audio(combined);update(data,'Scene 05 ready for review')
        except Exception as e:update(data,'Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
