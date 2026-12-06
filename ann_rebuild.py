"""Scene 04: rebuilt anniversary, native dialogue and continuous motion."""
import base64,math,struct,wave,subprocess,shutil
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageOps
from scene_two import task
from scene_one import run
from gas_rebuild import prepclip,verify_audio

# Reference artwork is from the approved mature cast, not the archived videos.
SHOTS=[
 ('arrival','wide',4,False,'The older heavyset husband Michael stands just inside the modest home holding a small brown grocery bag. His older Latina wife in burgundy dress sits on the sofa ready for a dinner out, looks toward him then looks away, deeply disappointed. Michael shifts his weight and looks toward her. Natural breathing, subtle camera movement, both silent, hands and bag stable, do not change locations or walk.'),
 ('anniversary','wife',8,True,'The only visible speaker is the older Latina wife, mature face and greying dark hair, burgundy dress. She looks at her husband off-screen and speaks EXACTLY once: "Are you serious? It’s our anniversary. You promised you were taking me out." Frustrated and hurt, mature American English female voice, subtle warm Latina accent, normal pacing. Natural visible lip articulation synchronized with speech. She remains seated; no other voices or people, no music.'),
 ('dinner','man',6,True,'Only Michael, heavyset middle aged white man with salt-and-pepper receding hair and stubble, navy work shirt. He looks down, then toward his wife offscreen and says EXACTLY once: "Baby, business was slow today. I thought I could cook something for us." A husky weary middle aged American man, sincere, embarrassed; clearly visible natural mouth articulation synchronized to words. No other speech or music, no hands, no new people.'),
 ('noodles','noodles',4,False,'A slow cinematic camera glide across the cheap instant noodles and brown grocery bag on the kitchen counter. Show the ordinary package and bag naturally, physically stationary; camera moves with subtle parallax, no hands or people, no labels, no text, no cuts.'),
 ('embarrassed','wife',4,True,'The only visible speaker is the same older Latina wife with gray-streaked dark hair and burgundy dress. She looks toward her husband offscreen, shakes her head slightly, says EXACTLY once "This is embarrassing." Hurt, disappointed, mature American English female voice with subtle warm Latina accent. Clearly visible synchronized lips, natural expression; no other voices, no music.'),
 ('reassure','man',4,True,'The only visible speaker is Michael, same heavyset older man with graying stubble and navy work shirt. He looks pleadingly toward his wife offscreen and says EXACTLY once "Things aren’t always going to be like this." Weary husky American middle aged male voice. Natural visible synchronized mouth articulation, never exaggerated, no other speech or music.'),
 ('last-year','wife',4,True,'The only visible speaker is the same older Latina wife, gray-streaked black hair and burgundy dress. She looks toward her husband offscreen, eyes filled with disappointment, then says EXACTLY once "That’s what you said last year." Mature American English female voice, subtle warm Latina accent, clear synchronized visible lip articulation, no other voices or music, restrained performance.'),
 ('promise','man',4,True,'The only visible speaker is Michael, same heavyset older man in navy work shirt. He swallows, looks toward his wife offscreen, then speaks EXACTLY once "Next year. I promise." A husky weary middle aged American man, voice quiet and sincere, visible natural synchronized lip articulation and then a quiet beat. No other speakers, no music, no hands.'),
 ('departure','door',4,False,'From behind, the same fully clothed older Latina woman in burgundy dress carries a simple handbag toward the entrance hallway, slowly takes a small step and walks out of the open doorway. Keep body proportions, dress, hair, handbag, and door geometry consistent; subdued movement, no turning toward camera, no other people, no speaking.'),
 ('alone','alone',6,False,'The same older heavyset man Michael sits alone at a modest kitchen table with a grocery bag and cheap instant noodles. The empty chair across from him remains empty. He breathes, shoulders sink and gaze slowly drops toward the table, natural restrained acting. Keep hands resting, props stationary, camera gently pushes in. Lighting remains constant, ordinary warm lamp, no speech or cuts.')
]
def reference(data,name):
    source=data/f'ann-still-{name}.png'
    if not source.is_file():raise RuntimeError('Missing saved reference artwork: '+name)
    p=data/f'ann-new-ref-{name}.jpg'
    if not p.exists():
        ImageOps.fit(Image.open(source).convert('RGB'),(720,1280)).save(p,quality=91)
    return 'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode()

def generate(api,data,shot):
    name,ref,secs,native,prompt=shot
    video=task(api,data,'ann-new-'+name,'image_to_video',{'model':'veo3.1' if native else 'veo3.1_fast','ratio':'720:1280','duration':secs,'audio':native,'promptImage':reference(data,ref),'promptText':'Cinematic mature stylized 3D animated family drama, vertical. Original character appearance and setting from reference. One continuous shot. '+prompt,'negativePrompt':'frozen frames, distorted anatomy, twisted neck, extra fingers, face morphing, floating objects, camera cuts, subtitles, overlapping speech, exaggerated facial expressions, background voices'},'mp4')
    if native:verify_audio(video)
    return video

def effect(path):
    # A short practical electrical relay click, followed by silence.
    rate=24000
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,rate,0,'NONE','not compressed'))
        buf=bytearray()
        for i in range(int(.22*rate)):
            t=i/rate
            v=.20*math.exp(-t*58)*(math.sin(2*math.pi*166*t)+.35*math.sin(2*math.pi*680*t))
            buf.extend(struct.pack('<h',int(v*32767)))
        f.writeframes(buf)

def export(data):
    final=data/'next-year-anniversary-reshoot-reviewed.mp4'
    combined=data/'next-year-active-four-scenes-verified.mp4'
    listing=data/'ann-new-tmp-list.txt'
    total=sum(s[2] for s in SHOTS)-2
    if not final.exists():
        clips=[]
        elapsed=0
        for name,_,duration,native,_ in SHOTS:
            target=data/f'ann-new-tmp-{name}.mp4'
            source=data/f'ann-new-{name}.mp4'
            if name=='noodles':
                # The renderer introduced an unnecessary hand; retain the moving close-up after it exits.
                duration=2
                trimmed=data/'ann-new-tmp-noodles-source.mp4'
                run(['-ss','2','-i',source,'-t','2','-c:v','libx264','-preset','veryfast','-crf','19','-threads','2','-an',trimmed])
                source=trimmed
            prepclip(source,target,duration,native)
            if name in ('reassure','last-year'):
                # Crop hallucinated lower-third glyphs without altering the native dialogue.
                cropped=data/f'ann-new-tmp-{name}-crop.mp4'
                run(['-i',target,'-vf','crop=918:1632:81:0,scale=1080:1920,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','copy',cropped])
                target.unlink(missing_ok=True);target=cropped
            if name=='alone':
                # A hard practical blackout, not a freeze or a dissolve. Preserve a dim silhouette.
                dark=data/'ann-new-tmp-blackout.mp4'
                run(['-i',target,'-vf',"eq=brightness=-0.43:contrast=0.72:saturation=0.5:enable='gte(t,4)'",'-c:v','libx264','-preset','veryfast','-crf','21','-threads','2','-c:a','copy',dark])
                target.unlink(missing_ok=True);target=dark
            clips.append(target);elapsed+=duration
        listing.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
        base=data/'ann-new-tmp-base.mp4'
        run(['-f','concat','-safe','0','-i',listing,'-c','copy',base])
        for p in clips:p.unlink(missing_ok=True)
        click=data/'ann-new-tmp-click.wav';effect(click)
        door_start=sum(s[2] for s in SHOTS[:8])-2
        blackout=total-2
        filt=f'[0:a]aresample=48000[n];[1:a]loudnorm=I=-28:LRA=7:TP=-3,volume=.43,afade=t=in:d=1,atrim=duration={blackout},aresample=48000[m];[2:a]loudnorm=I=-32:LRA=7:TP=-3,volume=.37,atrim=duration={blackout},aresample=48000[r];[3:a]volume=.44,aresample=48000,adelay={door_start*1000}:all=1[d];[4:a]aresample=48000,adelay={blackout*1000}:all=1[c];[n][m][r][d][c]amix=inputs=5:duration=first:normalize=0,alimiter=limit=.92[a]'
        tmp=data/'ann-new-final.part.mp4'
        run(['-i',base,'-stream_loop','-1','-i',data/'audio1-score.mp3','-stream_loop','-1','-i',data/'ann-room.mp3','-i',data/'ann-door.mp3','-i',click,'-filter_complex',filt,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t',total,'-movflags','+faststart',tmp])
        tmp.replace(final);verify_audio(final)
        base.unlink(missing_ok=True);click.unlink(missing_ok=True)
    if not combined.exists():
        # Rebuild from independently validated scene files, not mis-timestamped prior concatenations.
        parts=[data/'motion-scene-1.mp4',data/'next-year-gas-reshoot-reviewed.mp4',data/'next-year-shop-reshoot-reviewed.mp4',final]
        tmp=data/'ann-new-combined.part.mp4'
        def length(p):
            return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(p)]).decode().strip())
        durations=[length(p) for p in parts]
        print('Anniversary reshoot: individual durations '+str(durations),flush=True)
        if any(abs(d-e)>2 for d,e in zip(durations,[23,42,31.2,46])):raise RuntimeError('Unexpected duration in an individual scene; combined master withheld')
        expected=sum(durations)
        filters=[]
        for i in range(4):
            filters.append(f'[{i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=24,setpts=PTS-STARTPTS[v{i}]')
            filters.append(f'[{i}:a]aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[a{i}]')
        filters.append(''.join(f'[v{i}][a{i}]' for i in range(4))+'concat=n=4:v=1:a=1[v][a]')
        args=['-nostdin','-y','-hide_banner','-loglevel','error',*[arg for p in parts for arg in ('-i',str(p))],'-filter_complex',';'.join(filters),'-map','[v]','-map','[a]','-c:v','libx264','-crf','21','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-t',str(expected+.2),'-movflags','+faststart',str(tmp)]
        subprocess.run(['ffmpeg',*args],check=True,timeout=360)
        if abs(length(tmp)-expected)>1.0:raise RuntimeError('Combined duration failed verification')
        tmp.replace(combined);verify_audio(combined)
    for p in data.glob('ann-new-tmp-*'):p.unlink(missing_ok=True)

def produce(api,data):
    data=Path(data);status=data/'ann-new-status.txt'
    def update(s):status.write_text(s);print('Anniversary reshoot: '+s,flush=True)
    try:
        if (data/'next-year-active-four-scenes-verified.mp4').exists():update('Scene 04 ready for review · visual artifacts corrected');return
        if (data/'next-year-anniversary-reshoot-reviewed.mp4').exists():
            (data/'ann-new-combined.part.mp4').unlink(missing_ok=True)
            update('Rebuilding the active film from verified individual scenes')
            export(data);update('Scene 04 ready for review · visual artifacts corrected');return
        # Check required inputs before submitting any paid renders.
        for name in {s[1] for s in SHOTS}:reference(data,name)
        for name in ['audio1-score.mp3','ann-room.mp3','ann-door.mp3','next-year-active-through-shop-reviewed.mp4']:
            if not (data/name).exists():raise RuntimeError('Missing existing production asset '+name)
        free=shutil.disk_usage(data).free
        print('Anniversary reshoot: free volume MB '+str(free//1024//1024),flush=True)
        if free<180*1024*1024:raise RuntimeError('Insufficient volume space; approved assets preserved')
        update('Rendering ten new motion shots, including six synchronized speaking shots')
        with ThreadPoolExecutor(max_workers=3) as pool:
            for f in [pool.submit(generate,api,data,s) for s in SHOTS]:f.result()
        update('Assembling dialogue, soundtrack and final power outage')
        export(data);update('Scene 04 ready for review · visual artifacts corrected')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
