"""Scene 3: Another empty day, a consistent shop setting and landlord dialogue."""
import math,struct,wave,base64,time,json,shutil,os
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont,ImageOps,ImageFilter
from scene_one import run,normalize,FONT,BOLD
from scene_two import task,image_uri
from audio_mix import asset as audio_asset

W,H=720,1280
def log(s):print('Empty business: '+s,flush=True)
def make_shot(api,data,ident,prompt,motion,refs):
    original=data/('shop-still-'+ident+'.png')
    state=data/('shop-still-'+ident+'.task')
    body={'model':'gen4_image_turbo','ratio':'720:1280','promptText':prompt,'referenceImages':refs}
    if not original.exists() and state.exists():
        record=json.loads(state.read_text())
        if record.get('id'):
            detail=api('tasks/'+record['id'])
            if detail.get('status')=='FAILED':
                code=str(detail.get('failureCode',''));reason=str(detail.get('failure',''))
                log('Previous storefront asset failed: '+code+' '+reason[:300])
                if any(word in (code+' '+reason).lower() for word in ('moderation','safety','policy','prohibited')):
                    raise RuntimeError('Runway declined the storefront image under its content rules')
                # Retry one confirmed failed task with a neutral clothed character reference.
                # No paid duplicate on restart: the retry has its own persistent task ID.
                if ident=='open':
                    body['referenceImages']=[{'uri':image_uri(data/'gas-still-console.png',data,'shop-character-alt'),'tag':'michael'}]
                alternate=task(api,data,'shop-still-'+ident+'-retry','text_to_image',body,'png')
                shutil.copyfile(alternate,original)
    still=task(api,data,'shop-still-'+ident,'text_to_image',body,'png')
    uri=image_uri(still,data,'shop-ref-'+ident)
    return still,task(api,data,'shop-video-'+ident,'image_to_video',{'model':'gen4_turbo','ratio':'720:1280','duration':5,'promptImage':uri,'promptText':motion},'mp4')
def produce_shots(api,data,ref):
    # New business: a small independent hardware and home supplies shop. Maintain the same layout.
    char=[{'uri':ref,'tag':'michael'}]
    desc='The exact same older heavier-set white man from @michael, receding salt-and-pepper hair, grey stubble, full cheeks, faded navy work shirt and jeans, mature cinematic 3D animated drama, realistic proportions, no wife.'
    open_img,_=make_shot(api,data,'open',desc+' Early morning exterior of his modest independent neighborhood hardware and home-supplies shop: old brick facade, faded blue-green door frame, large front window, empty sidewalk, small generic unlettered shop sign, overcast dawn. He unlocks the entrance with a key, carries himself with weary determination. Vertical medium full-body shot. No visible logos or other customers.','He turns the key, pushes open the entrance, switches on the lights and steps inside slowly. Stable camera, natural motion, subdued emotions, no cut.',char)
    exterior={'uri':image_uri(open_img,data,'shop-ref-exterior'),'tag':'store'}
    wait_img,_=make_shot(api,data,'wait',desc+' Interior of the independent shop from @store, empty and quiet, modest faded blue-green door and front window, pegboards of hardware items and home supplies, unremarkable shelves, worn wooden checkout counter and small silent card terminal. Michael is behind counter wiping the surface with cloth, watching the entrance hopefully, overcast morning light. Vertical medium-wide shot, no customers, no text.','Michael wipes the counter, straightens a few boxes, slowly looks towards the empty entrance. Nobody comes in. Camera gently moves inward. No cut.',char+[exterior])
    inside={'uri':image_uri(wait_img,data,'shop-ref-interior'),'tag':'interior'}
    make_shot(api,data,'competitor',desc+' From behind Michael inside @interior, he stands at the large front window of his empty shop. Across a two-lane neighborhood street, an unbranded competing hardware shop is busy with a few customers entering and leaving carrying shopping bags. His foreground shoulder and grey hair visible, his body tense. Late afternoon muted natural light, layered cinematic composition, vertical. No legible signs.','Hold an over-the-shoulder view from inside the empty shop, shoppers across the street walk through the competitor door, Michael silently watches, shoulders sink slightly. Slow gentle push-in, no cut.',char+[inside])
    phone_img,_=make_shot(api,data,'phone',desc+' Inside @interior near the same checkout counter, late afternoon. Michael sits behind the worn checkout counter holding a black smartphone to his ear. He looks anxiously down, brow furrowed, visibly exhausted. Empty shelves behind him and front window with blue-green frame in background. Medium close-up, cinematic vertical.','Michael listens with a worried expression, takes a breath and speaks a few quiet words into the phone. He does not smile. Natural minimal movements, camera stays still, no cuts.',char+[inside])
    phone={'uri':image_uri(phone_img,data,'shop-ref-call'),'tag':'phone'}
    make_shot(api,data,'reaction',desc+' Exact same position and shop layout as @phone, same faded navy shirt and late afternoon light. Close medium shot of Michael sitting alone at the counter, holding phone near his ear, face weary and humiliated. Nobody else present. Camera holds on his expression. Vertical, no text.','He slowly lowers the phone, sets it on the counter, sits motionless, looks toward the unused card reader and finally hangs his head. End in an uncomfortable silence. Natural restrained acting and no cuts.',char+[phone])
def graphic(data,kind,stage=0):
    bg=ImageOps.fit(Image.open(data/'shop-still-wait.png').convert('RGB'),(W,H)).filter(ImageFilter.GaussianBlur(25))
    bg=Image.blend(bg,Image.new('RGB',(W,H),(10,15,22)),.68)
    d=ImageDraw.Draw(bg)
    def tx(x,y,s,size=26,fill='#dae5ed',bold=False):
        d.text((x,y),s,font=ImageFont.truetype(BOLD if bold else FONT,size),fill=fill,anchor='mm')
    if kind=='time':
        d.rounded_rectangle((64,374,656,902),38,fill='#141d28',outline='#526476',width=3)
        tx(360,451,'SHOP OPEN',30,'#91adbb',True)
        tx(360,574,['10:00 AM','12:45 PM','4:45 PM'][stage],70,'#e8e9ed',True)
        d.line((109,657,611,657),fill='#3c4a5c',width=2)
        tx(360,719,'CUSTOMERS TODAY',25,'#a9b8c8',True);tx(360,800,'0',70,'#e9b77b',True)
    else:
        d.rounded_rectangle((61,170,659,1120),60,fill='#0e151e',outline='#586779',width=4)
        tx(360,266,'INCOMING CALL',30,'#a5bac8',True)
        d.ellipse((277,340,443,506),fill='#283849')
        tx(360,423,'L',72,'#c4d6e4',True)
        tx(360,610,'Landlord',49,'#e7eaf0',True);tx(360,667,'Mobile',25,'#a5b3c0')
        d.ellipse((117,862,277,1022),fill='#b54f55');d.ellipse((443,862,603,1022),fill='#399069')
        tx(197,942,'✕',61,'white',True);tx(523,942,'✓',61,'white',True)
    return bg
def insert(data,kind,stage,duration):
    image=data/f'shop-tmp-{kind}-{stage}.png';video=data/f'shop-tmp-{kind}-{stage}.mp4'
    graphic(data,kind,stage).save(image)
    run(['-loop','1','-i',image,'-vf',"scale=1440:2560,zoompan=z='min(zoom+0.00025,1.025)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=24,format=yuv420p",'-t',duration,'-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-an',video]);return video
def edit(data):
    normal={}
    for ident in ['open','wait','competitor','phone','reaction']:
        source=data/f'shop-video-{ident}.mp4';target=data/f'shop-tmp-{ident}.mp4'
        if ident=='phone':
            run(['-i',source,'-vf','scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,setsar=1,tpad=stop_mode=clone:stop_duration=3,format=yuv420p','-t','8','-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',target])
        else:normalize(source,target)
        normal[ident]=target
    # 5+5+3+2+3+5+2+8+5 = 38 seconds
    clips=[normal['open'],normal['wait'],insert(data,'time',0,3),insert(data,'time',1,2),insert(data,'time',2,3),normal['competitor'],insert(data,'call',0,2),normal['phone'],normal['reaction']]
    lst=data/'shop-tmp-list.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
    out=data/'shop-edit.mp4';run(['-f','concat','-safe','0','-i',lst,'-c:v','copy','-an','-movflags','+faststart',out]);return out
def make_sounds(data):
    # Original tick + ring + call disconnect.
    path=data/'shop-events.wav';rate=22050;seconds=38
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,rate,seconds*rate,'NONE','not compressed'));buf=bytearray()
        for i in range(seconds*rate):
            t=i/rate;v=0.0
            if 10<=t<18:
                x=(t-10)%1
                if x<.05:v+=.045*math.sin(2*math.pi*920*x)*math.exp(-x*80)
            if 23<=t<25:
                x=(t-23)%0.65
                if x<.35:v+=.09*(math.sin(2*math.pi*440*x)+.6*math.sin(2*math.pi*554*x))*min(1,x/.03,(.35-x)/.03)
            if 35.1<=t<35.22:
                x=t-35.1;v+=.07*math.sin(2*math.pi*700*x)*math.sin(math.pi*x/.12)**2
            buf.extend(struct.pack('<h',int(max(-1,min(1,v))*32767)))
        f.writeframes(buf)
    return path
def audio(api,data):
    lines=[('Bernard','[sternly] Michael, I’m not calling you again. Pay the rent by Friday, or get out.'),('Clint','[weary] Please. Just give me until Friday.'),('Bernard','You said that last Friday.')]
    voices=[]
    for i,(voice,line) in enumerate(lines):
        voices.append(audio_asset(api,data,'shop-voice-'+str(i),'text_to_speech',{'model':'eleven_v3','voice':{'type':'runway-preset','presetId':voice},'promptText':line,'languageCode':'en','stability':0.5}))
    keys=audio_asset(api,data,'shop-keys','sound_effect',{'model':'eleven_text_to_sound_v2','promptText':'Close recording of metal keys jingling, turning in an old storefront lock, glass door creaking open and a small shop doorway bell. Natural sounds, no music or speech.','duration':5})
    ambient=audio_asset(api,data,'shop-ambient','sound_effect',{'model':'eleven_text_to_sound_v2','promptText':'Very quiet empty small shop interior atmosphere, faint electric fluorescent hum and distant street traffic muffled through glass, no voices, no music, no dramatic effects','duration':10})
    return voices,keys,ambient
def mix(data,edit,voices,keys,ambient):
    score=data/'audio1-score.mp3';events=make_sounds(data)
    filters=['[1:a]loudnorm=I=-26:LRA=7:TP=-3,volume=0.35,afade=t=in:d=2,afade=t=out:st=35:d=3,aresample=48000[music]','[2:a]loudnorm=I=-29:LRA=7:TP=-3,volume=0.75,aresample=48000[amb]','[3:a]volume=0.55,aresample=48000[keys]','[4:a]aresample=48000[fx]']
    for i,delay in enumerate([25000,30600,33200],5):
        # Telephone effect on landlord, dry/close Michael.
        f='highpass=f=300,lowpass=f=3300,' if i in (5,7) else ''
        filters.append(f'[{i}:a]{f}loudnorm=I=-18:LRA=7:TP=-2,aresample=48000,adelay={delay}:all=1[v{i}]')
    filters.append('[music][amb][keys][fx][v5][v6][v7]amix=inputs=7:duration=longest:normalize=0,alimiter=limit=.92[a]')
    target=data/'next-year-empty-business.part.mp4'
    run(['-i',edit,'-stream_loop','-1','-i',score,'-stream_loop','-1','-i',ambient,'-i',keys,'-i',events,*[arg for v in voices for arg in ('-i',v)],'-filter_complex',';'.join(filters),'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','160k','-t','38','-movflags','+faststart',target])
    target.replace(data/'next-year-empty-business.mp4')
    for p in data.glob('shop-tmp-*'):p.unlink(missing_ok=True)
def produce(api,data):
    data=Path(data);status=data/'shop-status.txt'
    def update(s):status.write_text(s);log(s)
    try:
        target=data/'next-year-empty-business.mp4'
        if target.exists():update('Ready · 38-second empty business scene');return
        # Use the earlier gas-station image with the approved attire, plus same mature cast identity.
        approved=os.getenv('SHOP_REFERENCE_B64','')
        if approved:
            # New separately created, fully clothed storefront reference, not the rejected output.
            source=data/'shop-still-open.png'
            if not source.exists():
                temp=data/'shop-reference.jpg';temp.write_bytes(base64.b64decode(approved))
                Image.open(temp).convert('RGB').save(source,format='PNG')
            ref='data:image/jpeg;base64,'+approved
        else:ref='data:image/jpeg;base64,'+base64.b64encode((data/'revised-reference.jpg').read_bytes()).decode()
        update('Generating the empty shop and landlord dialogue')
        with ThreadPoolExecutor(max_workers=2) as pool:
            sound=pool.submit(audio,api,data)
            produce_shots(api,data,ref)
            voices,keys,ambient=sound.result()
        update('Editing time passage, phone call and sound')
        cut=data/'shop-edit.mp4'
        if not cut.exists():cut=edit(data)
        mix(data,cut,voices,keys,ambient)
        update('Ready · 38-second empty business scene')
        first=data/'next-year-first-two-scenes.mp4'
        if first.exists():
            lst=data/'shop-tmp-combined.txt';lst.write_text("file '"+str(first)+"'\nfile '"+str(target)+"'")
            temp=data/'next-year-first-three-scenes.part.mp4'
            run(['-f','concat','-safe','0','-i',lst,'-c:v','libx264','-c:a','aac','-b:a','160k','-preset','veryfast','-threads','2','-movflags','+faststart',temp])
            temp.replace(data/'next-year-first-three-scenes.mp4');lst.unlink(missing_ok=True);log('First three scenes exported')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
