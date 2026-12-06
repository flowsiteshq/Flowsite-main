"""Quality-control edit: preserve audio, replace visually unstable motion without paid rerenders."""
from pathlib import Path
from scene_one import run
def log(s):print('Quality cut: '+s,flush=True)
def produce(data):
    data=Path(data);status=data/'quality-status.txt';out=data/'next-year-quality-cut.mp4'
    def update(s):status.write_text(s);log(s)
    if out.exists():update('Ready · corrected first three scenes');return
    try:
        update('Repairing unstable motion and prop distortions')
        # Each shot is cut from a reviewed excerpt, a clean held frame, or an exact insert.
        specs=[
            ('next-year-opening-sound.mp4',23,[('still','scene1-v2-first.mp4',0,5,1.0),('clip',None,5,13,1.0),('still','scene1-v2-reaction.mp4',3.5,5,1.38)]),
            ('next-year-gas-station.mp4',37,[('safe','gas-video-pump-card.mp4',0,5,1.4),('clip',None,5,4,1.0),('safe','gas-video-console.mp4',0,5,1.9),('clip',None,14,3,1.0),('still','gas-video-cashier.mp4',0.5,8,1.19),('still','gas-video-pump-gas.mp4',0.5,5,1.1),('clip',None,30,7,1.0)]),
            ('next-year-empty-business.mp4',38,[('safe','shop-video-open.mp4',0,5,1.4),('safe','shop-video-wait.mp4',0,5,1.75),('clip',None,10,15,1.0),('still','shop-video-phone.mp4',0.5,8,1.14),('slow','shop-video-reaction.mp4',2,5,3.0)])
        ]
        finals=[]
        for i,(source,duration,segments) in enumerate(specs):
            finished=data/f'quality-scene-{i+1}.mp4'
            if finished.exists():finals.append(finished);continue
            pieces=[]
            for n,(mode,raw,start,seconds,arg) in enumerate(segments):
                target=data/f'quality-tmp-{i}-{n}.mp4';pieces.append(target)
                src=data/(raw or source)
                base='scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,setsar=1'
                if mode=='still':
                    frame=data/f'quality-tmp-{i}-{n}.jpg'
                    run(['-ss',start,'-i',src,'-frames:v','1','-q:v','2',frame])
                    # Crop the top/center region to remove generated clock digits, prop and hand artifacts.
                    zoom=arg;vf=f"scale=1440:2560,zoompan=z='{zoom}+0.035*on/{max(1,seconds*24-1)}':x='iw/2-iw/zoom/2':y='ih*0.37-ih/zoom*0.37':d=1:s=720x1280:fps=24,format=yuv420p,setsar=1"
                    run(['-loop','1','-i',frame,'-vf',vf,'-t',seconds,'-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',target])
                elif mode=='safe':
                    vf=base+f",trim=duration={arg},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration={seconds-arg+0.10},scale=1440:2560,zoompan=z='1+0.035*on/{max(1,seconds*24-1)}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=24,format=yuv420p"
                    run(['-ss',start,'-i',src,'-vf',vf,'-t',seconds,'-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',target])
                elif mode=='slow':
                    vf=base+f',trim=duration={arg},setpts={seconds/arg}*PTS,fps=24,tpad=stop_mode=clone:stop_duration=0.2,format=yuv420p'
                    run(['-ss',start,'-i',src,'-vf',vf,'-t',seconds,'-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',target])
                else:
                    run(['-ss',start,'-i',src,'-vf',base+',format=yuv420p','-t',seconds,'-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',target])
            lst=data/f'quality-tmp-{i}.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in pieces))
            temp=data/f'quality-tmp-{i}-mix.mp4'
            run(['-f','concat','-safe','0','-i',lst,'-i',data/source,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-t',duration,'-movflags','+faststart',temp])
            temp.replace(finished);finals.append(finished);log(f'Corrected scene {i+1}')
        lst=data/'quality-tmp-total.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in finals))
        temp=data/'quality-tmp-total.mp4'
        run(['-f','concat','-safe','0','-i',lst,'-c:v','libx264','-c:a','aac','-b:a','160k','-preset','veryfast','-threads','2','-movflags','+faststart',temp])
        temp.replace(out)
        for p in data.glob('quality-tmp-*'):p.unlink(missing_ok=True)
        update('Ready · corrected first three scenes')
    except Exception as e:update('Correction incomplete: '+type(e).__name__)
