"""Generate separate dialogue and music stems, then mix them into the opening."""
import json,time,urllib.request,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from scene_one import run
def asset(api,data,name,endpoint,body):
    target=data/(name+'.mp3');state=data/(name+'.task')
    if target.is_file():return target
    if state.exists():
        record=json.loads(state.read_text())
        if not record.get('id'):raise RuntimeError(name+' submission previously interrupted; no automatic duplicate')
    else:
        state.write_text(json.dumps({'status':'SUBMITTING'}))
        result=api(endpoint,body)
        record={'id':result['id']};state.write_text(json.dumps(record))
        print('Audio/asset task accepted: '+name,flush=True)
    for _ in range(150):
        result=api('tasks/'+record['id']);status=result.get('status')
        if status=='SUCCEEDED':
            with urllib.request.urlopen(result['output'][0],timeout=90) as res:raw=res.read()
            tmp=target.with_suffix('.part');tmp.write_bytes(raw);tmp.replace(target)
            print('Audio stem saved: '+name,flush=True);return target
        if status in ('FAILED','CANCELED'):raise RuntimeError(name+' '+status)
        time.sleep(6)
    raise RuntimeError(name+' timed out')
def stems(api,data):
    lines=['[whispers] Damn.','[exhales] Come on, man.','[quietly] If I could just get five customers tomorrow.']
    def speech(i):
        return asset(api,data,'s1-voice-'+str(i),'text_to_speech',{'model':'eleven_v3','voice':{'type':'runway-preset','presetId':'Clint'},'promptText':lines[i],'languageCode':'en','stability':0.5})
    def music():
        return asset(api,data,'s1-score','text_to_music',{'model':'eleven_music_v2_5','promptText':'Original cinematic background score for an intimate adult drama. A middle-aged man cannot sleep because bills are draining his bank account. Sparse quiet felt piano notes, sustained low cello and soft ambient tension. Slow, deeply restrained, unresolved minor key, intimate human sadness. No percussion, no heroic theme, no trailer crescendo, no vocals. Leave room for dialogue and realistic phone alerts. Fade out unresolved.','duration':23,'instrumental':True})
    # Keep concurrent jobs bounded.
    with ThreadPoolExecutor(max_workers=2) as pool:
        m=pool.submit(music);v=[pool.submit(speech,i) for i in range(3)]
        return [f.result() for f in v],m.result()
def mix(data,video,voices,music,output):
    # Exactly 23s; preserve prior payment-alert track. Dialogue is inner voice,
    # not synced to mouth movement. Use short captions for silent viewing.
    filters=['[0:a]volume=0.85,aresample=48000[sfx]',
             '[1:a]loudnorm=I=-24:LRA=7:TP=-3,volume=0.4,afade=t=in:st=4:d=2,afade=t=out:st=21:d=2,aresample=48000[music]']
    delays=[8500,15100,19050]
    for i,delay in enumerate(delays,2):
        filters.append(f'[{i}:a]loudnorm=I=-18:LRA=7:TP=-2,aresample=48000,adelay={delay}:all=1[v{i}]')
    filters.append('[sfx][music][v2][v3][v4]amix=inputs=5:duration=first:normalize=0,alimiter=limit=0.9[a]')
    tmp=data/'next-year-final.part.mp4'
    run(['-i',video,'-i',music,*[arg for v in voices for arg in ('-i',v)],'-filter_complex',';'.join(filters),'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-t','23','-movflags','+faststart',tmp])
    tmp.replace(output);print('NEXT YEAR audio mix complete: '+output.name,flush=True)
