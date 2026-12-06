"""Scene 3: motion-first reshoot, single-speaker native dialogue."""
import os,base64,math,struct,wave,subprocess
from pathlib import Path
from PIL import Image,ImageOps
from concurrent.futures import ThreadPoolExecutor
from scene_two import task
from scene_one import run,FONT
from gas_rebuild import prepclip,verify_audio
SHOTS=[
 ('open','open',4,False,'Michael outside his tired neighborhood hardware shop. He slowly looks at the door and shifts his weight, then gently rests his hand at the door handle. Preserve exact older heavyset man, shop, clothes, and anatomy; subtle camera push, no cuts, no generated text, no speaking.'),
 ('wait','counter',8,False,'Michael stands at the counter in the empty hardware shop, no customers. His natural breathing and small shifts of weight are visible; he looks toward the door, glances down, and sighs silently. A slow subtle camera push. Keep his hands on the counter, face, clothing, and every shelf fixed. No speech, no cuts, no text.'),
 ('competition','competition',4,False,'Over Michael’s shoulder from inside his empty shop, customers across the street walk into the rival shop. Michael remains in the foreground, shifts his weight slightly and watches silently. Continuous motion, stable camera and geometry; no cuts, no speech, no text.'),
 ('listen','phone',8,False,'Close-up of Michael with phone held to ear. He listens quietly to a difficult phone call; mouth remains closed and still, eyes and brows react naturally, breathing and a small swallow visible. Phone and hand remain stable, no deformation, no speaking, no cuts or text.'),
 ('reply','phone',4,True,'Single close-up of Michael, same older heavyset man, phone held at ear. He takes a tiny breath then says exactly once in a husky weary American male voice: "Please, just give me until Friday." Clearly synchronized natural lip articulation for every word, desperate but restrained, then silent. No other voices, no music, no camera cuts, no body or phone changes.'),
 ('reaction','phone',6,False,'Close-up of Michael holding phone to ear, mouth closed. He listens silently, his face falls, gaze gradually lowers, shoulders sink a little as he absorbs the news. Keep phone and hand in same position, natural breathing, no talking, no cuts, no text.')]
def reference(data,name):
    p=data/f'shop-new-ref-{name}.jpg'
    if not p.exists():
        s=''.join(os.getenv(f'SHOP_NEW_{name.upper()}_{i:02d}','') for i in range(1,13))
        if not s:raise RuntimeError('Missing shop reference '+name)
        p.write_bytes(base64.b64decode(s))
    q=data/f'shop-new-input-{name}.jpg'
    if not q.exists():ImageOps.fit(Image.open(p).convert('RGB'),(720,1280)).save(q,quality=90)
    return 'data:image/jpeg;base64,'+base64.b64encode(q.read_bytes()).decode()
def generate(api,data,shot):
    name,ref,secs,native,prompt=shot
    p=task(api,data,'shop-new-'+name,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':secs,'audio':native,'promptImage':reference(data,ref),'promptText':'Cinematic stylized 3D animated drama, vertical, natural subtle performance. '+prompt,'negativePrompt':'face morphing, extra fingers, twisted neck, distorted anatomy, frozen frames, flickering, floating props, impossible motion, subtitles, camera cuts, overlapping dialogue'},'mp4')
    if native:verify_audio(p)
    return p
def ring(p):
    rate=24000
    with wave.open(str(p),'wb') as f:
        f.setparams((1,2,rate,0,'NONE','not compressed'));buf=bytearray()
        for i in range(32*rate):
            t=i/rate;v=0
            for st in (14.65,15.25):
                e=t-st
                if 0<=e<.35:v+=.07*(math.sin(2*math.pi*440*e)+math.sin(2*math.pi*480*e))*math.sin(math.pi*e/.35)**2
            buf.extend(struct.pack('<h',int(v*32767)))
        f.writeframes(buf)
def edit(data):
    clips=[]
    for name,_,secs,native,_ in SHOTS:
        p=prepclip(data/f'shop-new-{name}.mp4',data/f'shop-new-tmp-{name}.mp4',5.2 if name=='listen' else secs,native)
        if name=='wait':
            filters=[]
            for i,(label,start,end) in enumerate([('10:00 AM',0,2.66),('12:45 PM',2.67,5.33),('4:45 PM  |  0 CUSTOMERS',5.34,8)]):
                txt=data/f'shop-new-tmp-time-{i}.txt';txt.write_text(label)
                filters.append(f"drawtext=fontfile={FONT}:textfile={txt}:fontcolor=white:fontsize=42:box=1:boxcolor=black@0.62:boxborderw=15:x=66:y=145:enable='between(t,{start},{end})'")
            target=data/'shop-new-tmp-wait-times.mp4'
            run(['-i',p,'-vf',','.join(filters),'-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','copy',target]);p=target
        clips.append(p)
    listing=data/'shop-new-tmp-list.txt'
    listing.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
    base=data/'shop-new-tmp-base.mp4'
    run(['-f','concat','-safe','0','-i',listing,'-c','copy',base])
    ringtone=data/'shop-new-tmp-ring.wav';ring(ringtone)
    # Keep the phone at his ear until the reply; tighten the offscreen voice only if needed.
    duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(data/'shop-voice-0.mp3')]).decode().strip())
    speed=max(1.,duration/4.85)
    filt='[0:a]aresample=48000[n];[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.38,afade=t=in:d=1,afade=t=out:st=29.2:d=2,aresample=48000[m];[2:a]loudnorm=I=-31:LRA=7:TP=-3,volume=.38,aresample=48000[b];[3:a]aresample=48000[r];[4:a]atempo='+str(speed)+',highpass=f=260,lowpass=f=3400,loudnorm=I=-19:LRA=7:TP=-2,aresample=48000,adelay=16100:all=1[l0];[5:a]highpass=f=260,lowpass=f=3400,loudnorm=I=-19:LRA=7:TP=-2,aresample=48000,adelay=25350:all=1[l2];[6:a]volume=.34,aresample=48000,adelay=1000:all=1[k];[n][m][b][r][l0][l2][k]amix=inputs=7:duration=first:normalize=0,alimiter=limit=.92[a]'
    tmp=data/'shop-new-final.part.mp4'
    run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-stream_loop','-1','-i',data/'shop-ambient.mp3','-i',ringtone,'-i',data/'shop-voice-0.mp3','-i',data/'shop-voice-2.mp3','-i',data/'shop-keys.mp3','-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',31.2,'-movflags','+faststart',tmp])
    final=data/'next-year-shop-reshoot-reviewed.mp4';tmp.replace(final);verify_audio(final)
    listing.write_text("file '"+str(data/'next-year-active-cut-reviewed.mp4')+"'\nfile '"+str(final)+"'")
    tmp=data/'shop-new-combined.part.mp4'
    run(['-f','concat','-safe','0','-i',listing,'-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-movflags','+faststart',tmp])
    tmp.replace(data/'next-year-active-through-shop-reviewed.mp4')
    for p in data.glob('shop-new-tmp-*'):p.unlink(missing_ok=True)
def produce(api,data):
    data=Path(data);status=data/'shop-new-status.txt'
    def update(s):status.write_text(s);print('Shop reshoot: '+s,flush=True)
    try:
        if (data/'next-year-active-through-shop-reviewed.mp4').exists():update('Scene 03 ready for review · phone continuity corrected');return
        update('Reviewing new motion shots and final continuity edit')
        # Render dialogue first, so no additional shots are charged if it fails.
        generate(api,data,SHOTS[4])
        with ThreadPoolExecutor(max_workers=3) as pool:
            for f in [pool.submit(generate,api,data,s) for s in SHOTS if s[0]!='reply']:f.result()
        update('Mixing phone dialogue, score, ambience and assembling active cut')
        edit(data);update('Scene 03 ready for review · phone continuity corrected')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
