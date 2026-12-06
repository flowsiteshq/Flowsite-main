"""Premium gas-station reshoot. Native synchronized dialogue; stage-gated generation."""
import os,base64,json,subprocess
from pathlib import Path
from PIL import Image
from scene_two import task,image_uri
def log(s):print('Gas reshoot: '+s,flush=True)
def load_reference(data):
    target=data/'gas-v2-cashier-reference.jpg'
    if target.exists():return target
    chunks=[os.getenv(f'GAS_CASHIER_REF_{i:02d}','') for i in range(1,13)]
    value=''.join(chunks)
    if not value:raise RuntimeError('Cashier reference missing')
    target.write_bytes(base64.b64decode(value));return target
def verify_audio(path):
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height:format=duration','-of','json',str(path)]))
    if not any(x.get('codec_type')=='audio' for x in info.get('streams',[])):raise RuntimeError('Generated video has no native audio stream')
    log('Native-audio metadata verified: '+json.dumps(info))
    return info
def pilot(api,data):
    data=Path(data);status=data/'gas-v2-status.txt'
    def update(message):status.write_text(message);log(message)
    target=data/'gas-v2-cashier-dialogue.mp4'
    try:
        if target.exists():verify_audio(target);update('Cashier exchange ready for review');return
        reference=load_reference(data)
        update('Generating native dialogue and synchronized motion')
        img='data:image/jpeg;base64,'+base64.b64encode(reference.read_bytes()).decode()
        prompt=('Single continuous professionally staged cinematic 3D animated drama two-shot at a gas station counter. Keep the same two men and exactly the same positions, clothing and anatomy from the first frame. Michael is the tired heavier man on LEFT; cashier is the man behind the counter on RIGHT. One person speaks at a time with realistic visible lip articulation, the other listens with closed mouth. Native synchronized audio: Michael in a weary husky American male voice says, "Three dollars and eighty-five cents on pump six, please." Cashier in a distinct male voice asks, "Three eighty-five?" Michael quietly replies, "Yeah. That’s all I’ve got." Brief natural pauses, subdued disappointment, realistic store hum and no background music. Both faces remain clear, hands stationary, money fixed on counter, no walking, no exaggerated gestures, no camera cuts. Do not add other speech or subtitles.')
        clip=task(api,data,'gas-v2-cashier-dialogue','image_to_video',{'model':'veo3.1','ratio':'1080:1920','duration':8,'audio':True,'promptImage':img,'promptText':prompt,'negativePrompt':'static freeze, frozen mouth, mismatched speaking, distorted anatomy, morphing, extra limbs, face changes, flipped characters, floating money, camera cuts, text artifacts, background voices, music'},'mp4')
        verify_audio(clip);update('Cashier exchange ready for review')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))

from concurrent.futures import ThreadPoolExecutor
from scene_one import run
from scene_two import graphic
import math,struct,wave
SHOT_PLAN=[
 ('pumpcard','pumpcard',4,False,'veo3.1_fast','Michael at the gas pump, exactly the same older man, navy work shirt and burgundy sedan. He cautiously moves his debit card toward reader, stops and looks down anxiously. Keep hands anatomically correct, card rigid, pump fixed. Stable shot, natural restrained motion, no subtitles, no cuts.'),
 ('console','console',6,False,'veo3.1_fast','Inside the same parked sedan, Michael carefully searches the open center console and gathers the three small bills and coins already there. Keep enclosed cabin geometry, steering wheel, hands, five fingers, cash and coins consistent. He moves slowly and looks exhausted, no exaggerated movement or transformation. Camera stable, no cuts.'),
 ('michael-order','michael',6,True,'veo3.1','Cinematic medium close-up of the ONLY visible speaker, Michael, same older heavyset man with grey stubble and blue work shirt. He looks toward the cashier offscreen to his right, takes a breath, then speaks exactly: "Three dollars and eighty-five cents on pump six, please." Weary, quiet, husky middle-aged American man voice. Natural visible lip articulation synchronized to each word of this one line. No other dialogue, no additional people or voices, natural convenience-store ambience. Keep face and body geometry stable, no gestures, no cuts, no music.'),
 ('cashier','cashier',4,True,'veo3.1','Cinematic medium close-up of the ONLY visible speaker, the male cashier behind the counter in charcoal shirt. He looks toward Michael offscreen to his left, then says exactly once, "Three eighty-five?" His lips clearly articulate the words in sync with the audible spoken line. Distinct calm adult American male cashier voice, puzzled not mocking; natural beat of silence after the line. Money and hands remain fixed. No other dialogue, no additional people, no music, no camera cuts.'),
 ('michael-reply','michael',4,True,'veo3.1','Cinematic medium close-up of the ONLY visible speaker, Michael, exact older heavyset man from the still, navy blue shirt, tired face and grey stubble. He glances down shamefully, then says quietly and exactly once, "Yeah. That’s all I’ve got." Natural visible lip articulation in sync with the audible words. Weary husky middle-aged American male voice, natural pause after line. No other speech or people, no music, stable anatomy, no gestures, no cuts.'),
 ('fuel','fuel',4,False,'veo3.1_fast','Michael stands beside the same dark burgundy sedan, holding the fuel nozzle already inserted in the fuel port. He waits as gas flows, then lowers his gaze in quiet disappointment. Nozzle remains inserted with grip stable, hose stays connected, no swapping hands, no walking, no body rotation, realistic restrained movement, no camera cut.'),
 ('driver','driver',4,True,'veo3.1','Cinematic close-up of only Michael seated in his parked sedan at dawn. Stay same older heavy-set man in navy shirt, grey stubble, hands stay naturally on the steering wheel, looks ahead. He speaks exactly once, under his breath: "Please, just get me to work." Natural visible mouth movement synchronized to words, quiet weary American male voice. Subtle breath, no other speech or music, no moving car, no camera cuts, no body distortion.')]
def reference(data,name):
    path=data/f'gas-new-ref-{name}.jpg'
    if path.exists():return path
    value=''.join(os.getenv(f'GAS_NEW_{name.upper()}_{i:02d}','') for i in range(1,13))
    if not value:raise RuntimeError('Missing reference '+name)
    path.write_bytes(base64.b64decode(value));return path
def full_shot(api,data,item):
    name,ref,duration,audio,model,prompt=item
    src=reference(data,ref)
    # Match the successfully validated 720x1280 source dimensions of the pilot.
    prepared=data/f'gas-new-input-{ref}.jpg'
    if not prepared.exists():Image.open(src).convert('RGB').resize((720,1280),Image.Resampling.LANCZOS).save(prepared,quality=90)
    img='data:image/jpeg;base64,'+base64.b64encode(prepared.read_bytes()).decode()
    marker=data/f'gas-new-{name}.task'
    if marker.exists() and not json.loads(marker.read_text()).get('id'):
        old=data/f'gas-new-{name}.rejected-resolution'
        if not old.exists():marker.replace(old)
    clip=task(api,data,'gas-new-'+name,'image_to_video',{'model':model,'ratio':'720:1280','duration':duration,'audio':audio,'promptImage':img,'promptText':prompt,'negativePrompt':'distorted anatomy, frozen mouth when speaking, face swaps, shape morphing, extra fingers or limbs, floating props, flickering, unnatural camera cuts, gibberish text, overlapping speech, subtitles'},'mp4')
    if audio:verify_audio(clip)
    return clip
def prepclip(src,target,seconds,native):
    common=['-vf','scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=24,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','aac','-ar','48000','-ac','2','-b:a','160k','-t',seconds,'-movflags','+faststart',target]
    if native:
        run(['-i',src,'-map','0:v:0','-map','0:a:0','-af','loudnorm=I=-18:LRA=7:TP=-2,aresample=48000',*common])
    else:run(['-i',src,'-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v:0','-map','1:a:0',*common])
    return target
def insert(data,kind,stage,duration,bg):
    p=data/f'gas-new-tmp-{kind}-{stage}.png';raw=data/f'gas-new-tmp-{kind}-{stage}-raw.mp4';target=data/f'gas-new-tmp-{kind}-{stage}.mp4'
    graphic(data,kind,stage,bg).save(p)
    run(['-loop','1','-i',p,'-vf',"scale=1440:2560,zoompan=z='min(zoom+0.00025,1.022)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=24,format=yuv420p",'-t',duration,'-c:v','libx264','-preset','veryfast','-threads','2','-an',raw])
    return prepclip(raw,target,duration,False)
def event_audio(path):
    sample=24000;seconds=44;events=[(4.2,820,.23),(6.2,820,.23),(37.9,380,.15),(38.3,780,.2)]
    with wave.open(str(path),'wb') as f:
        f.setparams((1,2,sample,seconds*sample,'NONE','not compressed'));buf=bytearray()
        for i in range(seconds*sample):
            t=i/sample;val=0.
            for st,hz,dur in events:
                e=t-st
                if 0<=e<dur:val+=.11*math.sin(2*math.pi*hz*e)*math.sin(math.pi*e/dur)**2
            buf.extend(struct.pack('<h',int(max(-1,min(1,val))*32767)))
        f.writeframes(buf)
def edit_full(data):
    prepared={}
    for name,_,seconds,native,_,_ in SHOT_PLAN:
        prepared[name]=prepclip(data/f'gas-new-{name}.mp4',data/f'gas-new-tmp-{name}.mp4',seconds,native)
    card=reference(data,'pumpcard');console=reference(data,'console');driver=reference(data,'driver')
    clips=[prepared['pumpcard'],insert(data,'decline',0,2,card),insert(data,'decline',1,2,card),prepared['console'],insert(data,'change',0,2,console),prepared['michael-order'],prepared['cashier'],prepared['michael-reply'],prepared['fuel'],*[insert(data,'meter',i,1,card) for i in range(4)],insert(data,'fuel',0,2,driver),prepared['driver']]
    lst=data/'gas-new-tmp-list.txt';lst.write_text('\n'.join("file '"+str(p)+"'" for p in clips))
    base=data/'gas-new-edit.mp4';run(['-f','concat','-safe','0','-i',lst,'-c','copy','-movflags','+faststart',base])
    # Keep native dialogue audio where it was generated, add the existing score and environmental effects at low volume.
    bips=data/'gas-new-events.wav';event_audio(bips)
    score=data/'audio1-score.mp3';amb=data/'gas-ambience.mp3';coins=data/'gas-coins.mp3'
    filters='[0:a]aresample=48000[native];[1:a]loudnorm=I=-26:LRA=7:TP=-3,volume=.32,afade=t=in:d=1,afade=t=out:st=41:d=3,aresample=48000[music];[2:a]loudnorm=I=-30:LRA=7:TP=-3,volume=.48,aresample=48000[amb];[3:a]aresample=48000[beep];[4:a]volume=.55,aresample=48000,adelay=9000:all=1[coins];[native][music][amb][beep][coins]amix=inputs=5:duration=first:normalize=0,alimiter=limit=.92[a]'
    target=data/'gas-v2-final.part.mp4'
    run(['-i',base,'-stream_loop','-1','-i',score,'-stream_loop','-1','-i',amb,'-i',bips,'-i',coins,'-filter_complex',filters,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t','44','-movflags','+faststart',target])
    target.replace(data/'next-year-gas-reshoot.mp4')
    verify_audio(data/'next-year-gas-reshoot.mp4')
    # Retain opening only; prior gas/shop/anniversary exports stay archived.
    opening=data/'motion-scene-1.mp4';opening_hd=data/'gas-new-tmp-opening.mp4'
    prepclip(opening,opening_hd,23,True)
    lst.write_text("file '"+str(opening_hd)+"'\nfile '"+str(data/'next-year-gas-reshoot.mp4')+"'")
    tmp=data/'next-year-active-cut.part.mp4'
    run(['-f','concat','-safe','0','-i',lst,'-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-movflags','+faststart',tmp])
    tmp.replace(data/'next-year-active-cut.mp4')
    for p in data.glob('gas-new-tmp-*'):p.unlink(missing_ok=True)
def rebuild(api,data):
    data=Path(data);status=data/'gas-v2-status.txt'
    def update(s):status.write_text(s);log(s)
    try:
        if (data/'next-year-active-cut.mp4').exists():
            update('Applying final continuity edits');post_review(data);update('Ready for quality review · new gas station and retained opening');return
        update('Generating seven new premium shots')
        # Three simultaneous provider tasks maximum; saved task IDs prevent duplicate generation on restart.
        # Validate one corrected request first; only proceed when it succeeds.
        full_shot(api,data,SHOT_PLAN[0])
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures=[pool.submit(full_shot,api,data,shot) for shot in SHOT_PLAN[1:]]
            for f in futures:f.result()
        update('Assembling native dialogue, accurate prop displays, and audio')
        edit_full(data)
        post_review(data)
        update('Ready for quality review · new gas station and retained opening')
    except Exception as e:update('Incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))

def post_review(data):
    """Remove the final two seconds of the console shot where he returns the bills."""
    data=Path(data);source=data/'next-year-gas-reshoot.mp4'
    target=data/'next-year-gas-reshoot-reviewed.mp4';combined=data/'next-year-active-cut-reviewed.mp4'
    if not target.exists():
        temp=data/'gas-reviewed.part.mp4'
        filters='[0:v]trim=start=0:end=12,setpts=PTS-STARTPTS[v0];[0:a]atrim=start=0:end=12,asetpts=PTS-STARTPTS[a0];[0:v]trim=start=14:end=44,setpts=PTS-STARTPTS[v1];[0:a]atrim=start=14:end=44,asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]'
        run(['-i',source,'-filter_complex',filters,'-map','[v]','-map','[a]','-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-movflags','+faststart',temp])
        temp.replace(target);verify_audio(target)
    if not combined.exists():
        opening=data/'gas-reviewed-opening.mp4'
        prepclip(data/'motion-scene-1.mp4',opening,23,True)
        lst=data/'gas-reviewed-list.txt';lst.write_text("file '"+str(opening)+"'\nfile '"+str(target)+"'")
        tmp=data/'gas-reviewed-combined.part.mp4'
        run(['-f','concat','-safe','0','-i',lst,'-c:v','libx264','-crf','20','-preset','veryfast','-threads','2','-c:a','aac','-b:a','192k','-movflags','+faststart',tmp])
        tmp.replace(combined);opening.unlink(missing_ok=True);lst.unlink(missing_ok=True)
    log('Reviewed gas scene and active cut exported')
