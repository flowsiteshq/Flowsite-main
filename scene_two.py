"""Gas station scene. Durable per-asset tasks, accurate prop graphics, full audio mix."""
import base64,json,time,urllib.request,wave,struct,math,subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps,ImageFilter
from scene_one import run,normalize,FONT,BOLD
from audio_mix import asset as audio_asset
W,H=720,1280
SHOTS=[
 ('pump-card','03 · Card declined','From @michael use only the older heavyset white man, same receding salt-and-pepper hair, grey stubble and full face. He wears a faded navy work shirt, worn jeans. Vertical cinematic 3D animated drama. Dawn at small older American gas station, faded burgundy older sedan at pump six. Michael stands by pump, holding a debit card near its reader. Medium close-up, blue grey lighting, anxious expression, no readable text, do not include wife.','Michael hesitantly inserts his debit card into the reader, pauses, looks at the screen with concern. Remain in continuous medium view. Subtle realistic movement, tired expression, dawn, no cuts or text.'),
 ('console','04 · Last loose change','From @michael use the exact same older heavyset white man, receding grey hair, stubble, full face, faded navy work shirt. No wife. Interior of worn old burgundy sedan at a gas station at dawn. Passenger-side viewpoint of Michael bent over center console, open storage compartment containing several crumpled dollar bills and a few coins, receipts and charging cable. His left hand reaches into console. Cinematic stylized 3D drama, genuine desperation, vertical frame.','He rummages through receipts and old cables in the center console, slowly finds crumpled bills and some coins, gathers them into one hand, looks at them with exhausted relief. Subtle natural movements, no cuts, preserve his face and body.'),
 ('cashier','05 · Three dollars and eighty-five cents','From @michael use the exact same older heavyset white man with receding grey hair, face and stubble, faded navy work shirt, tired expression. No wife. Inside small plain American gas station convenience store at dawn, he stands opposite a middle-aged male cashier in ordinary dark polo shirt with no logo. Michael places three crumpled bills and a few coins on the counter, camera at medium distance to see both faces, tense and awkward, cinematic stylized 3D animated drama, vertical. No readable signage.','Michael places his last few crumpled bills and coins on the counter. The cashier looks down at the change, looks up, surprised. Michael lowers his eyes in embarrassment. Believable restrained movement, no cuts, no new people.'),
 ('pump-gas','06 · Just enough to get to work','From @michael use only the exact same older heavyset white man with grey receding hair, full face, stubble, faded navy work shirt and jeans. No wife. Dawn at modest gas station, beside the old burgundy sedan, Michael holding black gas nozzle inserted in car fuel port, standing with exhausted resigned expression. A grey gas pump is nearby. Cinematic stylized 3D drama, realistic quiet early morning, vertical framing, no readable text.','Michael squeezes the nozzle and waits. After a moment the pump abruptly stops, he squeezes the handle again and looks down discouraged. He stands silently, natural subdued movement, no cuts, same car and face.')
]
def log(s):print('Gas station: '+s,flush=True)
def task(api,data,ident,endpoint,body,extension):
    path=data/(ident+'.'+extension);record=data/(ident+'.task')
    if path.is_file():return path
    if record.exists():
        state=json.loads(record.read_text())
        if not state.get('id'):raise RuntimeError(ident+' interrupted; refusing duplicate charge')
    else:
        record.write_text(json.dumps({'status':'SUBMITTING'}));result=api(endpoint,body);state={'id':result['id']};record.write_text(json.dumps(state));log('accepted '+ident)
    for _ in range(180):
        result=api('tasks/'+state['id']);status=result.get('status')
        if status=='SUCCEEDED':
            with urllib.request.urlopen(result['output'][0],timeout=120) as res,open(path.with_suffix('.part'),'wb') as f:
                while True:
                    chunk=res.read(1024*1024)
                    if not chunk:break
                    f.write(chunk)
            path.with_suffix('.part').replace(path);log('saved '+ident);return path
        if status in ('FAILED','CANCELED'):
            log(ident+' '+status+' '+str(result.get('failureCode',''))+' '+str(result.get('failure',''))[:300])
            raise RuntimeError(ident+' '+status)
        time.sleep(8)
    raise RuntimeError(ident+' timed out')
def image_uri(path,data,name):
    jpg=data/(name+'.jpg')
    im=Image.open(path).convert('RGB');im.thumbnail((720,1280));im.save(jpg,quality=85)
    return 'data:image/jpeg;base64,'+base64.b64encode(jpg.read_bytes()).decode()
def generate_shot(api,data,shot,ref):
    ident,title,still,motion=shot
    start=task(api,data,'gas-still-'+ident,'text_to_image',{'model':'gen4_image_turbo','ratio':'720:1280','promptText':still,'referenceImages':[{'uri':ref,'tag':'michael'}]},'png')
    uri=image_uri(start,data,'gas-ref-'+ident)
    return task(api,data,'gas-video-'+ident,'image_to_video',{'model':'gen4_turbo','ratio':'720:1280','duration':5,'promptImage':uri,'promptText':motion},'mp4')
def graphic(data,kind,stage,background):
    im=ImageOps.fit(Image.open(background).convert('RGB'),(W,H)).filter(ImageFilter.GaussianBlur(28))
    im=Image.blend(im,Image.new('RGB',(W,H),(6,11,18)),.72);d=ImageDraw.Draw(im)
    def text(x,y,s,sz=26,color='#e1e9f3',bold=False,anchor='mm'):
        d.text((x,y),s,font=ImageFont.truetype(BOLD if bold else FONT,sz),fill=color,anchor=anchor)
    if kind=='decline':
        d.rounded_rectangle((64,280,656,1000),48,fill='#343c44',outline='#677583',width=4)
        d.rounded_rectangle((91,311,629,721),24,fill='#0e1c22')
        text(360,374,'PAY AT PUMP',30,'#bbccce',True)
        text(360,452,'TRANSACTION',40,'#e8eff1',True)
        text(360,511,'DECLINED',52,'#ff7373',True)
        text(360,610,'PLEASE SEE CASHIER',25,'#c9d4d9',True)
        for y in range(3):
            for x in range(3):
                d.rounded_rectangle((214+x*102,760+y*64,290+x*102,811+y*64),11,fill='#53606c')
        text(360,1082,'Second attempt' if stage==1 else 'First attempt',24,'#aec0d6')
    elif kind=='change':
        d.rounded_rectangle((50,368,670,912),35,fill='#182433',outline='#4b5a68',width=4)
        text(360,426,'Found in the center console',26,'#bccbd9')
        y=505
        for label,val in [('Three dollar bills','$3.00'),('Loose coins','$0.85')]:
            text(90,y,label,26,anchor='lm');text(630,y,val,30,bold=True,anchor='rm');y+=88
        d.line((87,681,633,681),fill='#526274',width=2)
        text(360,732,'TOTAL CASH',27,'#adbacb',True)
        text(360,812,'$3.85',76,'#f5d78d',True)
    elif kind=='meter':
        d.rounded_rectangle((50,250,670,1030),40,fill='#4c5157',outline='#8c9aa8',width=4)
        d.rounded_rectangle((75,280,645,811),20,fill='#15262c')
        text(360,349,'PUMP 6',30,'#c9d5d4',True)
        text(360,445,'SALE',27,'#a7b9b8')
        text(360,531,['$1.00','$2.00','$3.00','$3.85'][stage],76,'#d2f3df',True)
        if stage==3:text(360,657,'PREPAID LIMIT REACHED',25,'#ffd58b',True)
        else:text(360,657,'FUELING',26,'#a1b8b1')
        text(360,903,'REGULAR',26,'#e4e4e4',True)
    else:
        d.rounded_rectangle((60,340,660,940),45,fill='#0f1825',outline='#465064',width=4)
        text(360,428,'FUEL',32,'#bbc9d8',True)
        d.arc((120,475,600,890),180,360,fill='#536373',width=22)
        d.arc((120,475,600,890),180,203,fill='#ffb338',width=22)
        d.line((360,682,150,639),fill='#f3b149',width=10)
        d.ellipse((345,667,375,697),fill='#e4ad56')
        text(136,724,'E',32,'#f5a742',True);text(585,724,'F',32,'#d5e1e8',True)
        d.rounded_rectangle((155,792,565,864),18,fill='#352519')
        text(360,829,'LOW FUEL',30,'#ffba58',True)
    return im
def insert(data,kind,stage,duration,bg):
    img=data/f'gas-tmp-{kind}-{stage}.png';out=data/f'gas-tmp-{kind}-{stage}.mp4'
    graphic(data,kind,stage,bg).save(img)
    run(['-loop','1','-i',img,'-vf',"scale=1440:2560,zoompan=z='min(zoom+0.0003,1.028)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=24,format=yuv420p",'-t',duration,'-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-an',out]);return out
def make_edit(data):
    # 5 + 4 + 5 + 3 + 8 + 5 + 4 + 3 = 37 seconds
    clips=[]
    for ident in ('pump-card','console','cashier','pump-gas'):
        src=data/('gas-video-'+ident+'.mp4');out=data/('gas-tmp-'+ident+'.mp4')
        if ident=='cashier':
            run(['-i',src,'-vf','scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,setsar=1,tpad=stop_mode=clone:stop_duration=3,format=yuv420p','-t','8','-an','-c:v','libx264','-preset','veryfast','-crf','21','-threads','2',out])
        else:normalize(src,out)
        clips.append(out)
    bg=data/'gas-still-pump-card.png'; console=data/'gas-still-console.png'
    segments=[clips[0],insert(data,'decline',0,2,bg),insert(data,'decline',1,2,bg),clips[1],insert(data,'change',0,3,console),clips[2],clips[3],*[insert(data,'meter',i,1,bg) for i in range(4)],insert(data,'fuel',0,3,console)]
    lst=data/'gas-tmp-list.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in segments))
    target=data/'gas-edit.mp4';run(['-f','concat','-safe','0','-i',lst,'-c:v','copy','-an','-movflags','+faststart',target])
    return target
def voice_assets(api,data):
    lines=[('Clint','[quietly] Three dollars and eighty-five cents on pump six, please.'),('Mark','Three eighty-five?'),('Clint','[quietly] Yeah. That’s all I’ve got.'),('Clint','[whispers] Please... just get me to work.')]
    out=[]
    for i,(voice,line) in enumerate(lines):
        out.append(audio_asset(api,data,'gas-voice-'+str(i),'text_to_speech',{'model':'eleven_v3','voice':{'type':'runway-preset','presetId':voice},'promptText':line,'languageCode':'en','stability':0.5}))
    ambience=audio_asset(api,data,'gas-ambience','sound_effect',{'model':'eleven_text_to_sound_v2','promptText':'Quiet dawn at a small roadside gasoline station, soft distant road traffic, low air and mechanical hum, realistic natural environmental ambience, no voices, no music, no loud sudden sounds','duration':12})
    coins=audio_asset(api,data,'gas-coins','sound_effect',{'model':'eleven_text_to_sound_v2','promptText':'A few loose metallic coins and paper dollar bills being moved in a car console, soft coin clinks and paper rustle, close up, no voices or music','duration':3})
    return out,ambience,coins
def make_bips(path):
    rate=22050;seconds=37;events=[(5.2,820,.22),(7.2,820,.22),(33.85,380,.1),(34.2,780,.18)]
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,rate,int(rate*seconds),'NONE','not compressed'));buf=bytearray()
        for i in range(int(rate*seconds)):
            t=i/rate;v=0.
            for start,hz,dur in events:
                e=t-start
                if 0<=e<dur:v+=.13*math.sin(2*math.pi*hz*e)*math.sin(math.pi*e/dur)**2
            buf.extend(struct.pack('<h',int(max(-1,min(1,v))*32767)))
        f.writeframes(buf)
def mix(data,edit,voices,ambience,coins):
    score=data/'audio1-score.mp3';bips=data/'gas-beeps.wav';make_bips(bips)
    # Inputs: edit, looping score, looping ambient, beeps, coins, 4 voices
    filters=['[1:a]loudnorm=I=-26:LRA=7:TP=-3,volume=0.36,afade=t=in:d=1,afade=t=out:st=34:d=3,aresample=48000[music]',
             '[2:a]loudnorm=I=-29:LRA=7:TP=-3,volume=0.8,aresample=48000[amb]',
             '[3:a]aresample=48000[beep]',
             '[4:a]volume=0.4,aresample=48000,adelay=10000:all=1[coins]']
    for i,t in enumerate([17100,20800,22300,34100],5):
        filters.append(f'[{i}:a]loudnorm=I=-18:LRA=7:TP=-2,aresample=48000,adelay={t}:all=1[v{i}]')
    filters.append('[music][amb][beep][coins][v5][v6][v7][v8]amix=inputs=8:duration=longest:normalize=0,alimiter=limit=.92[a]')
    target=data/'next-year-gas-station.part.mp4'
    run(['-i',edit,'-stream_loop','-1','-i',score,'-stream_loop','-1','-i',ambience,'-i',bips,'-i',coins,*[arg for v in voices for arg in ('-i',v)],'-filter_complex',';'.join(filters),'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','160k','-t','37','-movflags','+faststart',target])
    target.replace(data/'next-year-gas-station.mp4')
    for p in data.glob('gas-tmp-*'):p.unlink(missing_ok=True)
def produce(api,data):
    data=Path(data);status=data/'gas-status.txt'
    def update(s):status.write_text(s);log(s)
    try:
        target=data/'next-year-gas-station.mp4'
        if target.is_file():update('Ready · 37-second gas station scene');return
        ref='data:image/jpeg;base64,'+base64.b64encode((data/'revised-reference.jpg').read_bytes()).decode()
        update('Generating character-consistent shots and dialogue')
        with ThreadPoolExecutor(max_workers=2) as pool:
            audio=pool.submit(voice_assets,api,data)
            for shot in SHOTS:
                update('Rendering '+shot[1]);generate_shot(api,data,shot,ref)
            voices,ambience,coins=audio.result()
        update('Editing card declines, loose change, gas pump and audio')
        edit=data/'gas-edit.mp4'
        if not edit.exists():edit=make_edit(data)
        mix(data,edit,voices,ambience,coins)
        update('Ready · 37-second gas station scene')
        # Assemble both finished, individually preserved scenes.
        first=data/'next-year-opening-sound.mp4';playlist=data/'gas-tmp-combined.txt'
        if first.exists():
            playlist.write_text("file '"+str(first)+"'\nfile '"+str(target)+"'")
            temp=data/'next-year-first-two-scenes.part.mp4'
            run(['-f','concat','-safe','0','-i',playlist,'-c:v','libx264','-c:a','aac','-b:a','160k','-preset','veryfast','-threads','2','-movflags','+faststart',temp])
            temp.replace(data/'next-year-first-two-scenes.mp4');playlist.unlink(missing_ok=True)
            log('First two scenes exported')
    except Exception as e:
        update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
