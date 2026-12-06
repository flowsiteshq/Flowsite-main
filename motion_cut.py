"""Motion-first edit: no freezes on people, preserve the synchronized audio and graphics."""
from pathlib import Path
import time
from scene_one import run
from scene_two import task,image_uri
def log(s):print('Motion cut: '+s,flush=True)
def segment(data,source,target,start,duration,zoom=1,cx=.5,cy=.5,blackout=False):
    vf='scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1'
    if zoom>1:
        w=int(720/zoom)//2*2;h=int(1280/zoom)//2*2
        x=int((720-w)*cx)//2*2;y=int((1280-h)*cy)//2*2
        vf+=f',crop={w}:{h}:{x}:{y},scale=720:1280'
    vf+=',fps=24,format=yuv420p,setsar=1'
    if blackout:vf+=",eq=brightness=-0.91:contrast=0.3:enable='gte(t,3)'"
    run(['-ss',start,'-i',data/source,'-vf',vf,'-t',duration,'-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',target])
def cut_scene(data,label,source,specs,duration):
    finished=data/f'motion-scene-{label}.mp4'
    if finished.exists():return finished
    pieces=[]
    for i,(raw,start,secs,zoom,cx,cy,blackout) in enumerate(specs):
        target=data/f'motion-tmp-{label}-{i}.mp4';pieces.append(target)
        segment(data,raw or source,target,start,secs,zoom,cx,cy,blackout)
    lst=data/f'motion-tmp-{label}.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in pieces))
    temp=data/f'motion-tmp-{label}-mix.mp4'
    run(['-f','concat','-safe','0','-i',lst,'-i',data/source,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-t',duration,'-movflags','+faststart',temp])
    temp.replace(finished)
    for p in pieces+[lst]:p.unlink(missing_ok=True)
    log(f'Scene {label} motion edit saved');return finished
def combine(data,files,name):
    final=data/name
    if final.exists():return final
    lst=data/'motion-tmp-combine.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in files))
    temp=data/'motion-tmp-combine.mp4'
    run(['-f','concat','-safe','0','-i',lst,'-c:v','libx264','-c:a','aac','-b:a','160k','-preset','veryfast','-threads','2','-movflags','+faststart',temp])
    temp.replace(final);lst.unlink(missing_ok=True);return final
def produce(api,data):
    data=Path(data);status=data/'motion-status.txt'
    def update(s):status.write_text(s);log(s)
    # All human shots use original continuously moving video, not freezes.
    # Reframe around the specific prop/body-motion issues identified during review.
    try:
        update('Re-editing the first three scenes without held character frames')
        a=cut_scene(data,'1','next-year-opening-sound.mp4',[
            ('scene1-v2-first.mp4',0,5,1.43,.48,0,False),(None,5,13,1,.5,.5,False),('scene1-v2-reaction.mp4',0,5,1.5,.42,0,False)],23)
        b=cut_scene(data,'2','next-year-gas-station.mp4',[
            ('gas-video-pump-card.mp4',0,5,1.52,.5,0,False),(None,5,4,1,.5,.5,False),('gas-video-console.mp4',0,5,1.34,.5,0,False),(None,14,3,1,.5,.5,False),
            ('gas-video-cashier.mp4',0,5,1.22,.55,0,False),('gas-video-cashier.mp4',2,3,1.5,.83,.04,False),
            ('gas-video-pump-gas.mp4',0,5,1.55,.43,0,False),(None,30,7,1,.5,.5,False)],37)
        c=cut_scene(data,'3','next-year-empty-business.mp4',[
            ('shop-video-open.mp4',0,2,1.05,.5,.1,False),('shop-video-wait.mp4',0,3,1.22,.53,.12,False),('shop-video-wait.mp4',0,5,1.08,.5,.1,False),(None,10,15,1,.5,.5,False),
            ('shop-video-phone.mp4',0,5,1.26,.5,0,False),('shop-video-phone.mp4',1,3,1.44,.46,0,False),('shop-video-reaction.mp4',0,5,1.18,.5,.1,False)],38)
        combine(data,[a,b,c],'next-year-motion-first-three.mp4')
        update('First three scenes ready · rendering the two anniversary inserts as motion')
        # Only two fresh video generations; preserve all voices and other finished shots.
        for name,prompt in [
            ('door','Locked camera and identical older fully clothed Latina woman in burgundy dress at doorway. Subtle natural shift of weight, slight head movement as she looks toward the door. She remains in the hallway; no walking, hand animation, door transformation or body twisting. Keep exact proportions, fixed camera, restrained cinematic 3D drama.'),
            ('alone','Locked cinematic shot of older heavyset man seated alone at kitchen table. Keep face body and hands in same position, natural quiet breathing, small downward gaze. No hand movement, no head rotation, no standing up, no frame morphing or camera cuts, realistic restrained emotion. Lamp remains lit throughout; outage will be added in editing.')]:
            still=data/f'ann-still-{name}.png'
            task(api,data,'ann-motion-'+name,'image_to_video',{'model':'gen4.5','ratio':'720:1280','duration':5,'promptImage':image_uri(still,data,'ann-motion-ref-'+name),'promptText':prompt},'mp4')
        d=cut_scene(data,'4','next-year-anniversary.mp4',[
            ('ann-video-wide.mp4',0,5,1,.5,.5,False),
            ('ann-video-wife.mp4',0,5,1.08,.5,.1,False),
            ('ann-video-man.mp4',0,5,1.08,.5,.1,False),
            (None,15,5,1,.5,.5,False),
            ('ann-video-man.mp4',0,5,1.2,.5,0,False),
            ('ann-video-wife.mp4',0,5,1.2,.5,0,False),
            ('ann-motion-door.mp4',0,5,1,.5,.5,False),
            ('ann-motion-alone.mp4',0,5,1,.5,.5,True),
            (None,40,3,1,.5,.5,False)],43)
        combine(data,[a,b,c,d],'next-year-motion-first-four.mp4')
        update('Ready · motion-first four-scene cut')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
