import os,json,uuid,base64,time,threading,urllib.request,urllib.error,hmac,subprocess
from pathlib import Path
from flask import Flask,request,jsonify,send_from_directory,Response
app=Flask(__name__)
app.config['MAX_CONTENT_LENGTH']=6*1024*1024
DATA=Path(os.getenv('DATA_DIR','/data')); DATA.mkdir(parents=True,exist_ok=True)
LOCK=threading.Lock()
KEY=os.getenv('RUNWAYML_API_SECRET','')
PASS=os.getenv('STUDIO_PASSWORD','')
PROMPT="Cinematic mature 3D animated drama. Maintain the exact character appearance and bedroom composition. The exhausted man is already awake, staring at the ceiling. His wife remains asleep beside him. His phone vibrates on the bedside table, and he slowly turns his eyes toward it with anxious resignation. Subtle natural breathing, restrained facial acting, slow cinematic push-in, cold moonlight. No cuts, no text, no time jump."
def api(path,body=None):
    req=urllib.request.Request('https://api.dev.runwayml.com/v1/'+path,data=None if body is None else json.dumps(body).encode(),headers={'Authorization':'Bearer '+KEY,'X-Runway-Version':'2024-11-06','Content-Type':'application/json','X-Runway-Tags':'project:next-year'},method='GET' if body is None else 'POST')
    try:
        with urllib.request.urlopen(req,timeout=60) as res:return json.load(res)
    except urllib.error.HTTPError as e:
        raise RuntimeError('Runway HTTP '+str(e.code)) from None
def write(job):
    p=DATA/(job['id']+'.json'); tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(job));tmp.replace(p)
def jobs():
    return sorted([json.loads(p.read_text()) for p in DATA.glob('*.json')],key=lambda j:j['created'],reverse=True)
def work(job,image=None):
    try:
        if not job.get('task'):
            if image is None:raise RuntimeError('Submission interrupted; do not retry automatically.')
            job['status']='SUBMITTING';write(job)
            result=api('image_to_video',{'model':'gen4_turbo','promptImage':image,'promptText':job['prompt'],'ratio':'720:1280','duration':5})
            job['task']=result['id'];write(job)
            print('Runway submission accepted: '+job['id'],flush=True)
        for _ in range(180):
            result=api('tasks/'+job['task']); job['status']=result.get('status','UNKNOWN');write(job)
            if job['status']=='SUCCEEDED':
                url=result['output'][0]
                with urllib.request.urlopen(url,timeout=120) as res,open(DATA/(job['id']+'.part'),'wb') as f:
                    while True:
                        chunk=res.read(1024*1024)
                        if not chunk:break
                        f.write(chunk)
                (DATA/(job['id']+'.part')).replace(DATA/(job['id']+'.mp4'))
                print('Runway clip saved: '+job['id'],flush=True);return
            if job['status'] in ['FAILED','CANCELED']: 
                job['error']='Generation '+job['status'].lower();write(job);print('Runway '+job['status'],flush=True);return
            time.sleep(10)
        raise RuntimeError('Polling timed out; reload service to resume task.')
    except Exception as e:
        job['status']='ERROR';job['error']=str(e) if isinstance(e,RuntimeError) else type(e).__name__;write(job);print('Studio error: '+job['error'],flush=True)
def launch(prompt,image,title,ident=None):
    with LOCK:
        if any(j['status'] in ['QUEUED','SUBMITTING','PENDING','RUNNING','THROTTLED'] for j in jobs()):raise RuntimeError('A shot is already in progress.')
        job={'id':ident or str(uuid.uuid4()),'title':title,'prompt':prompt,'status':'QUEUED','created':time.time()}
        write(job);threading.Thread(target=work,args=(job,image),daemon=True).start();return job
@app.before_request
def protect():
    if request.path=='/health':return
    a=request.authorization
    if not PASS or not a or not hmac.compare_digest(a.username or '', 'vincent') or not hmac.compare_digest(a.password or '',PASS):
        return Response('Studio authentication required',401,{'WWW-Authenticate':'Basic realm="FlowSites Studios"'})
    if request.method=='POST' and request.headers.get('X-Studio-Action')!='1':return jsonify(error='Invalid request'),403
@app.get('/health')
def health():return 'ok'
@app.get('/')
def home():return send_from_directory('static','index.html')
@app.get('/api/jobs')
def list_jobs():return jsonify(jobs())
@app.get('/api/reference')
def reference():
    p=DATA/'reference.jpg'
    if p.exists():return send_from_directory(DATA,p.name)
    return '',404
@app.post('/api/generate')
def generate():
    b=request.get_json(silent=True) or {};prompt=b.get('prompt','');image=b.get('image','')
    if not KEY:return jsonify(error='Runway key not configured'),503
    if not isinstance(prompt,str) or not 1<=len(prompt)<=1000:return jsonify(error='Enter a prompt of 1–1000 characters'),400
    if not image and (DATA/'reference.jpg').exists():image='data:image/jpeg;base64,'+base64.b64encode((DATA/'reference.jpg').read_bytes()).decode()
    if not isinstance(image,str) or not image.startswith(('data:image/jpeg;base64,','data:image/png;base64,','data:image/webp;base64,')) or len(image)>5_000_000:return jsonify(error='Supply a JPEG, PNG or WebP reference under 3.5 MB'),400
    try:return jsonify(launch(prompt,image,str(b.get('title','Untitled shot'))[:100]))
    except RuntimeError as e:return jsonify(error=str(e)),409
@app.get('/media/<name>')
def media(name):
    if not name.endswith('.mp4'):return '',404
    return send_from_directory(DATA,name)
@app.post('/api/assemble')
def assemble():
    ids=(request.get_json(silent=True) or {}).get('ids',[])
    if not isinstance(ids,list) or not 1<=len(ids)<=60 or any(not isinstance(i,str) or not any(j['id']==i and j['status']=='SUCCEEDED' for j in jobs()) or not (DATA/(i+'.mp4')).is_file() for i in ids):return jsonify(error='Select completed clips'),400
    name='edit-'+str(uuid.uuid4());lst=DATA/(name+'.txt');lst.write_text('\n'.join("file '"+str(DATA/(i+'.mp4'))+"'" for i in ids))
    try:
        subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i',str(lst),'-c:v','libx264','-pix_fmt','yuv420p','-an','-movflags','+faststart',str(DATA/(name+'.mp4'))],check=True,timeout=180)
        return jsonify(url='/media/'+name+'.mp4')
    except Exception:return jsonify(error='Assembly failed'),500
    finally:lst.unlink(missing_ok=True)
def startup():
    try:
        api('organization');print('Runway API authentication verified',flush=True)
    except Exception as e:print('Runway authentication check: '+str(e),flush=True)
    for j in jobs():
        if j['status'] in ['QUEUED','SUBMITTING','PENDING','RUNNING','THROTTLED'] or (j['status']=='SUCCEEDED' and not (DATA/(j['id']+'.mp4')).exists()):
            threading.Thread(target=work,args=(j,),daemon=True).start()
    ref=os.getenv('OPENING_REFERENCE_B64','')
    if ref and not (DATA/'reference.jpg').exists():(DATA/'reference.jpg').write_bytes(base64.b64decode(ref))
    marker=DATA/'opening-test-started'
    if KEY and ref and os.getenv('AUTO_TEST')=='1' and not marker.exists():
        marker.touch()
        try:launch(PROMPT,'data:image/jpeg;base64,'+ref,'01 · Sleepless at 3:17 AM','opening-test')
        except Exception as e:print('Opening test could not start: '+str(e),flush=True)
if __name__=='__main__':
    threading.Thread(target=startup,daemon=True).start()
    app.run(host='0.0.0.0',port=int(os.getenv('PORT','8080')),threaded=True)
