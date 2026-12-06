"""Revise the two static promotional inserts without requesting new renders."""
from pathlib import Path
import subprocess,tempfile,json
import hope_rebuild,ending_rebuild
DIR=ending_rebuild.MASTER_DIR/'price-free'
NAMES={'next-year-hope.mp4':(12.,16.),'next-year-ending.mp4':(20.,None),'next-year-active-seven-scenes.mp4':(204.27,208.27),'next-year-active-eight-scenes.mp4':(204.27,208.27)}
def run(args):
 subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y']+list(map(str,args)),check=True,timeout=180)
def probe(p):
 return json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames,duration,start_time,time_base','-of','json',str(p)]))['streams'][0]
def patch(src,dst,interval):
 s,e=interval
 kind='card' if e is None else 'ad'
 with tempfile.TemporaryDirectory() as wd:
  w=Path(wd)
  raw=ending_rebuild.card_clip(w) if kind=='card' else hope_rebuild.ui_clip(w,'ad')
  pts=[];start=float(probe(src)['start_time'])
  for l in subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','packet=pts_time,flags','-of','csv=p=0',str(src)]).decode().splitlines():
   fields=l.split(',')
   if len(fields)>1 and 'K' in fields[1]:
    try:pts.append(float(fields[0])-start)
    except ValueError:pass
  times=[min(pts,key=lambda p:abs(p-t)) for t in ([s] if e is None else [s,e])]
  if any(abs(a-b)>.13 for a,b in zip(times,([s] if e is None else [s,e]))):raise RuntimeError('Unexpected graphics boundaries')
  run(['-i',src,'-map','0:v','-c','copy','-f','segment','-segment_times',','.join(map(str,times)),'-segment_time_delta','0.025','-reset_timestamps','1',w/'seg-%02d.mp4'])
  segs=sorted(w.glob('seg-*'));assert len(segs)==len(times)+1
  out=w/'corrected.mp4'
  run(['-i',raw,'-map','0:v','-c','copy','-video_track_timescale',str(probe(segs[1])['time_base'].split('/')[1]),out])
  assert probe(out)['nb_frames']==probe(segs[1])['nb_frames']
  segs[1]=out
  listing=w/'list.txt';listing.write_text('\n'.join("file '"+str(p)+"'\nduration "+str(probe(p)['duration']) for p in segs))
  part=dst.with_suffix('.part.mp4')
  run(['-f','concat','-safe','0','-i',listing,'-i',src,'-map','0:v','-map','1:a','-c','copy','-movflags','+faststart',part])
  a,b=probe(src),probe(part)
  assert a['nb_frames']==b['nb_frames'] and abs(float(a['duration'])-float(b['duration']))<.25
  part.replace(dst)
  print('Price revision: verified '+dst.name,flush=True)
def startup(data):
 DIR.mkdir(parents=True,exist_ok=True)
 for name,interval in NAMES.items():
  src=data/name;dst=DIR/name
  if src.exists() and not dst.exists():
   try:patch(src,dst,interval)
   except Exception as e:print('Price revision: '+name+' incomplete: '+str(e),flush=True)
 if all((DIR/n).exists() for n in ('next-year-hope.mp4','next-year-ending.mp4')):
  ending_rebuild.assemble(data,{})
 else:
  ending_rebuild.update(data,'Corrected film awaiting revised graphic exports')
