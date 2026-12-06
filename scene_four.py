"""Anniversary: constrained camera movement, separately recorded dialogue, deterministic outage."""
import os,base64,time,math,struct,wave
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont,ImageOps
from scene_one import run,FONT,BOLD
from scene_two import task,image_uri
from audio_mix import asset as audio_asset
def log(s):print('Anniversary: '+s,flush=True)
def image(api,data,name,prompt,refs):
    return task(api,data,'ann-still-'+name,'text_to_image',{'model':'gen4_image_turbo','ratio':'720:1280','promptText':prompt,'referenceImages':refs},'png')
def video(api,data,name,still,prompt):
    return task(api,data,'ann-video-'+name,'image_to_video',{'model':'gen4_turbo','ratio':'720:1280','duration':5,'promptImage':image_uri(still,data,'ann-ref-'+name),'promptText':prompt},'mp4')
def shots(api,data):
    ref=data/'ann-still-wide.png'
    if not ref.exists():
        b64=os.getenv('ANNIVERSARY_REFERENCE_B64','')
        if not b64:raise RuntimeError('Missing anniversary reference')
        jpg=data/'anniversary-reference.jpg';jpg.write_bytes(base64.b64decode(b64));Image.open(jpg).convert('RGB').save(ref,format='PNG')
    uri=image_uri(ref,data,'ann-couple')
    refs=[{'uri':uri,'tag':'couple'}]
    video(api,data,'wide',ref,'Locked stable camera, identical fully clothed man and woman, poses and body proportions unchanged. Both remain still, minimal natural breathing and one subtle blink, man looks tired, wife looks disappointed. No speaking, no walking, no limb or hand motions, no object movement, no camera rotation, no cuts. Slow very gentle camera push in.')
    wife=image(api,data,'wife','Cinematic close-up of the older Latina wife from @couple, exact face, grey-streaked dark hair, age lines, burgundy dress, sitting on the same worn living room sofa. She looks hurt and irritated toward her husband offscreen, natural grounded expression. Crop at shoulders, hands not in frame, modest warm lamp light, mature 3D drama, no text, vertical.',refs)
    man=image(api,data,'man','Cinematic close-up of older heavyset man from @couple, exact receding grey hair, fuller face and greying stubble, same navy work shirt, standing in same living room under dim warm lamp light. He looks ashamed toward his wife offscreen, slightly downcast eyes. Crop at shoulders, no hands or props in frame, mature grounded 3D drama, vertical.',refs)
    # Reaction shots only; static posture and hands out of frame reduce temporal artifacts.
    video(api,data,'wife',wife,'A held cinematic close-up. Keep exact identity, expression and face geometry. Only subtle natural breathing and a small blink, restrained disappointment. No mouth movements, no dramatic head turn, no hands, no morphing, no cuts, no changing background.')
    video(api,data,'man',man,'A held cinematic close-up. Keep exact face geometry and proportions. He breathes quietly and drops his eyes a little with shame. No mouth movements, no dramatic head turn, no hands, no morphing, no cuts, no changing background.')
    image(api,data,'noodles','A single cinematic close-up of an inexpensive pack of instant noodles inside a small brown paper grocery bag on a worn wooden kitchen counter in the modest home from @couple. One plain package with noodles visible through clear plastic, inexpensive meal, dim warm lamplight, no person or hands, no logos or text, vertical still.',refs)
    image(api,data,'door','Quiet cinematic scene of the same older Latina woman in a modest burgundy dress from @couple, now standing in the entrance hallway facing away from camera holding a simple purse, ready to leave. Fully clothed, no husband visible, static pose, no walking, no extreme gestures. Same blue-green doorway, warm living room lamp, dusk outside, vertical cinematic still.',refs)
    image(api,data,'alone','The same older heavyset man from @couple sits alone at a modest kitchen table in the same home, head slightly lowered, navy work shirt, grocery bag and an unbranded packet of noodles on the table. A single lamp lights the room. Empty chair across from him, quiet sad composition, hands resting still, no wife, no text, vertical original cinematic 3D drama.',refs)
def still(data,name,duration,zoom=1.0,blackout=False):
    source=data/('ann-still-'+name+'.png');target=data/('ann-tmp-'+name+'.mp4')
    vf=f"scale=1440:2560:force_original_aspect_ratio=increase,crop=1440:2560,zoompan=z='{zoom}+0.035*on/{max(duration*24-1,1)}':x='iw/2-iw/zoom/2':y='ih*0.38-ih/zoom*0.38':d=1:s=720x1280:fps=24,setsar=1,format=yuv420p"
    if blackout:vf+=",eq=brightness=-0.91:contrast=0.3:enable='gte(t,3)'"
    run(['-loop','1','-i',source,'-vf',vf,'-t',duration,'-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-an',target])
    return target
def restrained(data,name):
    # Keep the initial 2 seconds of animated motion, then gentle camera motion on the stable frame.
    source=data/('ann-video-'+name+'.mp4');target=data/('ann-tmp-motion-'+name+'.mp4')
    vf="scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,setsar=1,trim=duration=2,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=3.1,scale=1440:2560,zoompan=z='1+0.03*on/119':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=24,format=yuv420p"
    run(['-i',source,'-vf',vf,'-t','5','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-an',target]);return target
def edit(data):
    clips=[restrained(data,'wide'),restrained(data,'wife'),restrained(data,'man'),still(data,'noodles',5),still(data,'man',5,1.08),still(data,'wife',5,1.08),still(data,'door',5),still(data,'alone',5,1.0,True)]
    # 3 seconds of a clean, deterministic title, not AI-generated typography.
    title=data/'ann-tmp-title.png';im=Image.new('RGB',(720,1280),'black');d=ImageDraw.Draw(im);d.text((360,640),'NEXT YEAR',font=ImageFont.truetype(BOLD,66),fill='white',anchor='mm');im.save(title)
    t=data/'ann-tmp-title.mp4';run(['-loop','1','-i',title,'-t','3','-r','24','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-threads','2','-an',t]);clips.append(t)
    lst=data/'ann-tmp-list.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
    out=data/'ann-edit.mp4';run(['-f','concat','-safe','0','-i',lst,'-c:v','copy','-an','-movflags','+faststart',out]);return out
def audio(api,data):
    # Wife's voice is consistent across all her future scenes (Niki).
    lines=[('Clint','Where are you going?'),('Niki','[frustrated] Are you serious?'),('Niki','It’s our anniversary. You promised you were taking me out.'),('Clint','[weary] Baby, business was slow today. I thought I could cook something for us.'),('Niki','This is embarrassing.'),('Clint','Things aren’t always going to be like this.'),('Niki','That’s what you said last year.'),('Clint','[quietly] Next year. I promise.')]
    files=[]
    for i,(voice,line) in enumerate(lines):
        files.append(audio_asset(api,data,'ann-voice-'+str(i),'text_to_speech',{'model':'eleven_v3','voice':{'type':'runway-preset','presetId':voice},'promptText':line,'languageCode':'en','stability':0.5}))
    room=audio_asset(api,data,'ann-room','sound_effect',{'model':'eleven_text_to_sound_v2','promptText':'Quiet modest home at night, almost silent room ambience with very faint refrigerator hum, natural, no dialogue, no music','duration':10})
    door=audio_asset(api,data,'ann-door','sound_effect',{'model':'eleven_text_to_sound_v2','promptText':'Several ordinary footsteps across a wooden floor, front door opens and then closes firmly with a latch click, realistic indoors, no conversation, no music','duration':5})
    return files,room,door
def mix(data,edit,voices,room,door):
    # Score cuts off with the electricity; final title in silence.
    score=data/'audio1-score.mp3'
    filters=['[1:a]loudnorm=I=-26:LRA=7:TP=-3,volume=0.28,afade=t=out:st=37:d=1,atrim=duration=38,aresample=48000[music]','[2:a]loudnorm=I=-30:LRA=7:TP=-3,volume=.6,atrim=duration=38,aresample=48000[room]','[3:a]volume=.65,aresample=48000,adelay=30000:all=1[door]']
    for i,delay in enumerate([1000,3200,5100,10100,16500,20200,25200,28000],4):
        filters.append(f'[{i}:a]loudnorm=I=-18:LRA=7:TP=-2,aresample=48000,adelay={delay}:all=1[v{i}]')
    labels='[music][room][door]'+''.join(f'[v{i}]' for i in range(4,12))
    filters.append(labels+'amix=inputs=11:duration=longest:normalize=0,alimiter=limit=.92,apad[a]')
    tmp=data/'next-year-anniversary.part.mp4'
    run(['-i',edit,'-stream_loop','-1','-i',score,'-stream_loop','-1','-i',room,'-i',door,*[arg for v in voices for arg in ('-i',v)],'-filter_complex',';'.join(filters),'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','160k','-t','43','-movflags','+faststart',tmp])
    tmp.replace(data/'next-year-anniversary.mp4')
    for p in data.glob('ann-tmp-*'):p.unlink(missing_ok=True)
def produce(api,data):
    data=Path(data);status=data/'ann-status.txt';target=data/'next-year-anniversary.mp4'
    def update(s):status.write_text(s);log(s)
    try:
        if target.exists():update('Ready · 43-second anniversary scene');return
        if not os.getenv('ANNIVERSARY_REFERENCE_B64'):return
        update('Generating restrained character shots and dialogue')
        with ThreadPoolExecutor(max_workers=2) as pool:
            sound=pool.submit(audio,api,data)
            shots(api,data)
            voices,room,door=sound.result()
        update('Editing the anniversary and power outage')
        if not (data/'ann-edit.mp4').exists():edit(data)
        mix(data,data/'ann-edit.mp4',voices,room,door)
        update('Ready · 43-second anniversary scene')
        # Prefer corrected first-three-scene cut. It is generated in parallel, wait briefly if needed.
        first=data/'next-year-quality-cut.mp4'
        for _ in range(60):
            if first.exists():break
            time.sleep(3)
        if not first.exists():first=data/'next-year-first-three-scenes.mp4'
        if first.exists():
            lst=data/'ann-tmp-combined.txt';lst.write_text("file '"+str(first)+"'\nfile '"+str(target)+"'")
            temp=data/'next-year-first-four-scenes.part.mp4'
            run(['-f','concat','-safe','0','-i',lst,'-c:v','libx264','-c:a','aac','-b:a','160k','-preset','veryfast','-threads','2','-movflags','+faststart',temp])
            temp.replace(data/'next-year-first-four-scenes.mp4');lst.unlink(missing_ok=True);log('First four scenes exported')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
