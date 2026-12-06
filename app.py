import os,json,uuid,base64,time,threading,urllib.request,urllib.error,hmac,subprocess
from pathlib import Path
from flask import Flask,request,jsonify,send_from_directory,Response,session,redirect,render_template_string
import scene_one
import audio_mix
import scene_two
import scene_three
import review
import clean_cut
import scene_four
import motion_cut
import gas_rebuild
import shop_rebuild
import ann_rebuild
import betray_rebuild
import home_rebuild
import hope_rebuild
import comeback_rebuild
import ending_rebuild
import price_revision
from PIL import Image,ImageOps
import io
app=Flask(__name__)
app.config['MAX_CONTENT_LENGTH']=6*1024*1024
DATA=Path(os.getenv('DATA_DIR','/data')); DATA.mkdir(parents=True,exist_ok=True)
LOCK=threading.Lock()
KEY=os.getenv('RUNWAYML_API_SECRET','')
PASS=os.getenv('STUDIO_PASSWORD','')
import hashlib
app.secret_key=hashlib.sha256(('studio-session-v1:'+PASS).encode()).digest() if PASS else os.urandom(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SECURE=True,SESSION_COOKIE_SAMESITE='Strict')
PROMPT="Cinematic mature 3D animated drama. Maintain the exact character appearance and bedroom composition. The exhausted man is already awake, staring at the ceiling. His wife remains asleep beside him. His phone vibrates on the bedside table, and he slowly turns his eyes toward it with anxious resignation. Subtle natural breathing, restrained facial acting, slow cinematic push-in, cold moonlight. No cuts, no text, no time jump."
def api(path,body=None):
    req=urllib.request.Request('https://api.dev.runwayml.com/v1/'+path,data=None if body is None else json.dumps(body).encode(),headers={'Authorization':'Bearer '+KEY,'X-Runway-Version':'2024-11-06','Content-Type':'application/json','X-Runway-Tags':'project:next-year'},method='GET' if body is None else 'POST')
    try:
        with urllib.request.urlopen(req,timeout=60) as res:return json.load(res)
    except urllib.error.HTTPError as e:
        try:
            err=json.loads(e.read())
            # Log only provider error/issue text; never log request payloads or credentials.
            messages=[]
            for k in ('error','message'):
                if isinstance(err.get(k),str):messages.append(err[k][:250])
            for item in err.get('issues',[])[:5]:
                if isinstance(item,dict):
                    messages.append(str(item.get('path',''))[:100]+': '+str(item.get('message',''))[:180])
            safe=' | '.join(messages).replace(KEY,'[redacted]') if KEY else ' | '.join(messages)
            if 'data:image' in safe or 'data:audio' in safe:safe='Provider validation error (media detail omitted)'
            print('Runway HTTP '+str(e.code)+' '+safe,flush=True)
        except Exception:safe=''
        raise RuntimeError('Runway HTTP '+str(e.code)+((' · '+safe) if safe else '')) from None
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
    if request.path in ('/health','/review-login'):return
    a=request.authorization
    if not PASS or not (session.get('studio_auth') is True or (a and hmac.compare_digest(a.username or '', 'vincent') and hmac.compare_digest(a.password or '',PASS))):
        return Response('Studio authentication required',401,{'WWW-Authenticate':'Basic realm="FlowSites Studios"'})
    if request.method=='POST' and request.headers.get('X-Studio-Action')!='1':return jsonify(error='Invalid request'),403
@app.route('/review-login',methods=['GET','POST'])
def review_login():
    error=''
    if request.method=='POST':
        user=request.form.get('username','');password=request.form.get('password','')
        if PASS and hmac.compare_digest(user,'vincent') and hmac.compare_digest(password,PASS):
            session.clear();session['studio_auth']=True;return redirect('/review')
        error='Incorrect studio credentials.'
    return render_template_string("""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio review sign-in</title><style>body{background:#11151d;color:#eef;font:16px system-ui;max-width:420px;margin:60px auto;padding:20px}input{display:block;width:100%;box-sizing:border-box;padding:12px;margin:8px 0 20px;background:#232935;border:1px solid #576375;border-radius:8px;color:white}button{padding:12px 18px;background:#ef914a;border:0;border-radius:8px;font-weight:bold}</style><h1>FlowSites Studios</h1><p>Private production review</p><form method="post"><label>Username<input name="username" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button type="submit">Sign in</button></form><p>{{error}}</p>""",error=error)
@app.get('/review')
def review_page():
    try:idx=int(request.args.get('shot','0'))
    except ValueError:idx=0
    idx=max(0,min(idx,len(review.SHOTS)-1))
    return render_template_string("""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shot quality review</title><style>body{background:#11151d;color:#eef;font:16px system-ui;max-width:1120px;margin:auto;padding:20px}a{color:#f8ac6e}img{width:100%;max-width:1060px;border:1px solid #46515f;border-radius:8px}video{height:420px;max-width:100%}article{padding:16px 0;border-bottom:1px solid #45505f}nav{display:flex;flex-wrap:wrap;gap:12px}</style><h1>Shot quality review</h1><p>Ten sample frames per clip. Click a shot to inspect it; play the original clip to check movement.</p><nav>{% for i,label,name in items %}<a href="/review?shot={{i}}">{{label}}</a>{% endfor %}</nav><article><h2>{{label}}</h2><img src="/review/frame/{{index}}" alt="Contact sheet: {{label}}"><p><video controls preload="metadata" src="/media/{{name}}"></video></p><a href="/">Back to studio</a></article>""",items=[(i,l,n) for i,(l,n) in enumerate(review.SHOTS)],index=idx,label=review.SHOTS[idx][0],name=review.SHOTS[idx][1])
@app.get('/review/frame/<int:index>')
def review_frame(index):
    if not 0<=index<len(review.SHOTS):return '',404
    try:return send_from_directory(DATA,review.sheet(DATA,index).name)
    except FileNotFoundError:return '',404
@app.get('/health')
def health():return 'ok'
@app.get('/')
def home():return send_from_directory('static','index.html')
@app.get('/api/jobs')
def list_jobs():return jsonify(jobs())
@app.get('/api/sequence')
def sequence():
    final=DATA/'next-year-opening-sound.mp4'
    old=DATA/'next-year-opening.mp4'
    ready=final.is_file() or old.is_file()
    statusfile=DATA/'scene1-v2-status.txt'
    state=statusfile.read_text() if statusfile.exists() else ((DATA/'scene1-status.txt').read_text() if (DATA/'scene1-status.txt').exists() else 'Preparing')
    return jsonify(ready=ready,status=state,url='/media/'+(final.name if final.is_file() else old.name) if ready else None)
@app.get('/api/gas-scene')
def gas_scene():
    p=DATA/'next-year-gas-station.mp4'; status=DATA/'gas-status.txt'
    return jsonify(ready=p.is_file(),status=status.read_text() if status.exists() else 'Preparing gas station scene',url='/media/'+p.name if p.is_file() else None,combined='/media/next-year-first-two-scenes.mp4' if (DATA/'next-year-first-two-scenes.mp4').exists() else None)
@app.get('/api/shop-scene')
def shop_scene():
    p=DATA/'next-year-empty-business.mp4'; status=DATA/'shop-status.txt'
    return jsonify(ready=p.is_file(),status=status.read_text() if status.exists() else 'Preparing empty business scene',url='/media/'+p.name if p.is_file() else None,combined='/media/next-year-first-three-scenes.mp4' if (DATA/'next-year-first-three-scenes.mp4').exists() else None)
@app.get('/api/quality-cut')
def quality_cut():
    p=DATA/'next-year-quality-cut.mp4'; status=DATA/'quality-status.txt'
    return jsonify(ready=p.is_file(),status=status.read_text() if status.exists() else 'Preparing corrections',url='/media/'+p.name if p.is_file() else None)
@app.get('/api/anniversary')
def anniversary():
    p=DATA/'next-year-anniversary.mp4'; status=DATA/'ann-status.txt'
    return jsonify(ready=p.is_file(),status=status.read_text() if status.exists() else 'Preparing anniversary scene',url='/media/'+p.name if p.is_file() else None,combined='/media/next-year-first-four-scenes.mp4' if (DATA/'next-year-first-four-scenes.mp4').exists() else None)
@app.get('/api/motion-cut')
def motion_cut_status():
    p=DATA/'next-year-motion-first-four.mp4'; first=DATA/'next-year-motion-first-three.mp4'; status=DATA/'motion-status.txt'
    return jsonify(ready=p.is_file() or first.is_file(),status=status.read_text() if status.exists() else 'Preparing motion-first cut',url='/media/'+(p.name if p.is_file() else first.name) if p.is_file() or first.is_file() else None,combined='/media/'+p.name if p.is_file() else None)
@app.get('/api/gas-reshoot')
def gas_reshoot():
    p=DATA/'gas-v2-cashier-dialogue.mp4'; status=DATA/'gas-v2-status.txt'
    return jsonify(ready=p.is_file(),status=status.read_text() if status.exists() else 'Preparing gas station reshoot',url='/media/'+p.name if p.is_file() else None,full='/media/next-year-gas-reshoot-reviewed.mp4' if (DATA/'next-year-gas-reshoot-reviewed.mp4').is_file() else None,combined='/media/next-year-active-cut-reviewed.mp4' if (DATA/'next-year-active-cut-reviewed.mp4').is_file() else None)
@app.post('/api/shop-references')
def shop_references():
    # Private authenticated upload, restricted to the four new shot reference names.
    required={'open','counter','competition','phone'}
    if not (DATA/'next-year-active-cut-reviewed.mp4').exists():return jsonify(error='Approve the prior scene first'),409
    uploaded={}
    try:
        for f in request.files.getlist('reference'):
            name=Path(f.filename).stem
            if name not in required or name in uploaded:return jsonify(error='Select all four named references'),400
            raw=f.read(1600000)
            with Image.open(io.BytesIO(raw)) as pic:
                if pic.width*pic.height>5000000:return jsonify(error='Reference dimensions too large'),400
                uploaded[name]=ImageOps.fit(pic.convert('RGB'),(720,1280))
    except Exception:return jsonify(error='Invalid image'),400
    if set(uploaded)!=required:return jsonify(error='Select all four named references'),400
    with LOCK:
        if (DATA/'shop-new-reply.task').exists() or any((DATA/f'shop-new-ref-{n}.jpg').exists() for n in required):return jsonify(error='References already accepted; no duplicate render will be started'),409
        for name,img in uploaded.items():
            img.save(DATA/f'shop-new-ref-{name}.jpg',quality=92)
        threading.Thread(target=shop_rebuild.produce,args=(api,DATA),daemon=True).start()
    return jsonify(message='Four new references accepted. Rendering Scene 03.')
@app.get('/api/shop-reshoot')
def shop_reshoot():
    scene=DATA/'next-year-shop-reshoot-reviewed.mp4';combined=DATA/'next-year-active-through-shop-reviewed.mp4';status=DATA/'shop-new-status.txt'
    return jsonify(status=status.read_text() if status.exists() else 'Preparing shop reshoot',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None)
@app.get('/api/ann-reshoot')
def ann_reshoot():
    scene=DATA/'next-year-anniversary-reshoot-reviewed.mp4';combined=DATA/'next-year-active-four-scenes-verified.mp4';status=DATA/'ann-new-status.txt'
    return jsonify(status=status.read_text() if status.exists() else 'Preparing anniversary reshoot',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None)
@app.post('/api/betray-references')
def betray_references():
    required=betray_rebuild.REFS
    if not (DATA/'next-year-active-four-scenes-verified.mp4').exists():return jsonify(error='Verified Scene 04 master is not yet ready'),409
    uploaded={}
    try:
        for f in request.files.getlist('reference'):
            name=Path(f.filename).stem
            if name not in required or name in uploaded:return jsonify(error='Select the four named references'),400
            raw=f.read(1600000)
            with Image.open(io.BytesIO(raw)) as pic:
                if pic.width*pic.height>5000000:return jsonify(error='Reference dimensions too large'),400
                uploaded[name]=ImageOps.fit(pic.convert('RGB'),(720,1280))
    except Exception:return jsonify(error='Invalid image'),400
    if set(uploaded)!=required:return jsonify(error='Select all four named references'),400
    with LOCK:
        if any((DATA/f'betray-ref-{n}.jpg').exists() for n in required):return jsonify(error='References already accepted'),409
        for name,img in uploaded.items():img.save(DATA/f'betray-ref-{name}.jpg',quality=92)
        threading.Thread(target=betray_rebuild.shots,args=(api,DATA),daemon=True).start()
    return jsonify(message='References accepted. Rendering Scene 05.')
@app.post('/api/betray-assemble')
def betray_assemble():
    if not all((DATA/f'betray-new-{s[0]}.mp4').exists() for s in betray_rebuild.SHOTS):return jsonify(error='Wait for all shots to finish'),409
    body=request.get_json(silent=True) or {};opts={}
    try:
        for name,spec in body.items():
            if name not in {s[0] for s in betray_rebuild.SHOTS} or not isinstance(spec,dict):raise ValueError()
            opts[name]={'crop':bool(spec.get('crop',False))}
            if 'start' in spec:opts[name]['start']=float(spec['start'])
            if 'end' in spec:opts[name]['end']=float(spec['end'])
    except Exception:return jsonify(error='Invalid edit options'),400
    threading.Thread(target=betray_rebuild.assemble,args=(DATA,opts),daemon=True).start()
    return jsonify(message='Assembling Scene 05')
@app.get('/api/betray-reshoot')
def betray_reshoot():
    scene=DATA/'next-year-betrayal.mp4';combined=DATA/'next-year-active-five-scenes.mp4';status=DATA/'betray-status.txt'
    return jsonify(status=status.read_text() if status.exists() else 'Awaiting reference artwork',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None,shots_ready=all((DATA/f'betray-new-{s[0]}.mp4').exists() for s in betray_rebuild.SHOTS))
@app.post('/api/home-references')
def home_references():
    required=home_rebuild.REFS
    if not (DATA/'next-year-active-five-scenes.mp4').exists():return jsonify(error='Verified Scene 05 master is not yet ready'),409
    uploaded={}
    try:
        for f in request.files.getlist('reference'):
            name=Path(f.filename).stem
            if name not in required or name in uploaded:return jsonify(error='Select the five named references'),400
            raw=f.read(1600000)
            with Image.open(io.BytesIO(raw)) as pic:
                if pic.width*pic.height>5000000:return jsonify(error='Reference dimensions too large'),400
                uploaded[name]=ImageOps.fit(pic.convert('RGB'),(720,1280))
    except Exception:return jsonify(error='Invalid image'),400
    if set(uploaded)!=required:return jsonify(error='Select all five named references'),400
    with LOCK:
        if any((DATA/f'home-ref-{n}.jpg').exists() for n in required):return jsonify(error='References already accepted'),409
        for name,img in uploaded.items():img.save(DATA/f'home-ref-{name}.jpg',quality=92)
        threading.Thread(target=home_rebuild.shots,args=(api,DATA),daemon=True).start()
    return jsonify(message='References accepted. Rendering Scene 06.')
@app.post('/api/home-assemble')
def home_assemble():
    if not all((DATA/f'home-new-{s[0]}.mp4').exists() for s in home_rebuild.SHOTS):return jsonify(error='Wait for all shots to finish'),409
    body=request.get_json(silent=True) or {};opts={}
    try:
        for name,spec in body.items():
            if name not in {s[0] for s in home_rebuild.SHOTS} or not isinstance(spec,dict):raise ValueError()
            opts[name]={'crop':bool(spec.get('crop',False))}
            if 'start' in spec:opts[name]['start']=float(spec['start'])
            if 'end' in spec:opts[name]['end']=float(spec['end'])
    except Exception:return jsonify(error='Invalid edit options'),400
    threading.Thread(target=home_rebuild.assemble,args=(DATA,opts),daemon=True).start()
    return jsonify(message='Assembling Scene 06')
@app.get('/api/home-reshoot')
def home_reshoot():
    scene=DATA/'next-year-no-home.mp4';combined=DATA/'next-year-active-six-scenes.mp4';status=DATA/'home-status.txt'
    return jsonify(status=status.read_text() if status.exists() else 'Awaiting reference artwork',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None,shots_ready=all((DATA/f'home-new-{s[0]}.mp4').exists() for s in home_rebuild.SHOTS))
@app.post('/api/hope-references')
def hope_references():
    required=hope_rebuild.REFS
    if not (DATA/'next-year-active-six-scenes.mp4').exists():return jsonify(error='Verified Scene 06 master is not yet ready'),409
    uploaded={}
    try:
        for f in request.files.getlist('reference'):
            name=Path(f.filename).stem
            if name not in required or name in uploaded:return jsonify(error='Select the two named references'),400
            raw=f.read(1600000)
            with Image.open(io.BytesIO(raw)) as pic:
                if pic.width*pic.height>5000000:return jsonify(error='Reference dimensions too large'),400
                uploaded[name]=ImageOps.fit(pic.convert('RGB'),(720,1280))
    except Exception:return jsonify(error='Invalid image'),400
    if set(uploaded)!=required:return jsonify(error='Select both named references'),400
    with LOCK:
        if any((DATA/f'hope-ref-{n}.jpg').exists() for n in required):return jsonify(error='References already accepted'),409
        for name,img in uploaded.items():img.save(DATA/f'hope-ref-{name}.jpg',quality=92)
        threading.Thread(target=hope_rebuild.shots,args=(api,DATA),daemon=True).start()
    return jsonify(message='References accepted. Rendering Scene 07.')
@app.post('/api/hope-assemble')
def hope_assemble():
    if not all((DATA/f'hope-new-{s[0]}.mp4').exists() for s in hope_rebuild.SHOTS):return jsonify(error='Wait for all shots to finish'),409
    body=request.get_json(silent=True) or {};opts={}
    try:
        for name,spec in body.items():
            if name not in {s[0] for s in hope_rebuild.SHOTS} or not isinstance(spec,dict):raise ValueError()
            opts[name]={'crop':bool(spec.get('crop',False))}
            if 'start' in spec:opts[name]['start']=float(spec['start'])
            if 'end' in spec:opts[name]['end']=float(spec['end'])
    except Exception:return jsonify(error='Invalid edit options'),400
    threading.Thread(target=hope_rebuild.assemble,args=(DATA,opts),daemon=True).start()
    return jsonify(message='Assembling Scene 07')
@app.post('/api/hope-resume')
def hope_resume():
    status=DATA/'hope-status.txt'
    if not status.exists() or 'not have enough credits' not in status.read_text().lower():return jsonify(error='No credit-rejected render to resume'),409
    threading.Thread(target=hope_rebuild.resume,args=(api,DATA),daemon=True).start()
    return jsonify(message='Resuming the credit-rejected dialogue shots')
@app.get('/api/hope-reshoot')
def hope_reshoot():
    scene=DATA/'next-year-hope.mp4';combined=DATA/'next-year-active-seven-scenes.mp4';status=DATA/'hope-status.txt';preview=DATA/'next-year-hope-preview.mp4'
    return jsonify(status=status.read_text() if status.exists() else 'Awaiting reference artwork',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None,shots_ready=all((DATA/f'hope-new-{s[0]}.mp4').exists() for s in hope_rebuild.SHOTS),preview='/media/'+preview.name if preview.exists() else None)
@app.post('/api/comeback-references')
def comeback_references():
    required=comeback_rebuild.REFS
    if not (DATA/'next-year-active-seven-scenes.mp4').exists():return jsonify(error='Verified Scene 07 master is not yet ready'),409
    uploaded={}
    try:
        for f in request.files.getlist('reference'):
            name=Path(f.filename).stem
            if name not in required or name in uploaded:return jsonify(error='Select the three named references'),400
            raw=f.read(1600000)
            with Image.open(io.BytesIO(raw)) as pic:
                if pic.width*pic.height>5000000:return jsonify(error='Reference dimensions too large'),400
                uploaded[name]=ImageOps.fit(pic.convert('RGB'),(720,1280))
    except Exception:return jsonify(error='Invalid image'),400
    if set(uploaded)!=required:return jsonify(error='Select all three named references'),400
    with LOCK:
        if any((DATA/f'comeback-ref-{n}.jpg').exists() for n in required):return jsonify(error='References already accepted'),409
        for name,img in uploaded.items():img.save(DATA/f'comeback-ref-{name}.jpg',quality=92)
        threading.Thread(target=comeback_rebuild.shots,args=(api,DATA),daemon=True).start()
    return jsonify(message='References accepted. Rendering Scene 08.')
@app.post('/api/comeback-assemble')
def comeback_assemble():
    if not all((DATA/f'comeback-new-{s[0]}.mp4').exists() for s in comeback_rebuild.SHOTS):return jsonify(error='Wait for all shots to finish'),409
    body=request.get_json(silent=True) or {};opts={}
    try:
        for name,spec in body.items():
            if name not in {s[0] for s in comeback_rebuild.SHOTS} or not isinstance(spec,dict):raise ValueError()
            opts[name]={'crop':bool(spec.get('crop',False))}
            if 'start' in spec:opts[name]['start']=float(spec['start'])
            if 'end' in spec:opts[name]['end']=float(spec['end'])
    except Exception:return jsonify(error='Invalid edit options'),400
    threading.Thread(target=comeback_rebuild.assemble,args=(DATA,opts),daemon=True).start()
    return jsonify(message='Assembling Scene 08')
@app.get('/api/comeback-reshoot')
def comeback_reshoot():
    scene=DATA/'next-year-comeback.mp4';combined=DATA/'next-year-active-eight-scenes.mp4';status=DATA/'comeback-status.txt'
    return jsonify(status=status.read_text() if status.exists() else 'Awaiting reference artwork',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None,shots_ready=all((DATA/f'comeback-new-{s[0]}.mp4').exists() for s in comeback_rebuild.SHOTS))
@app.post('/api/ending-references')
def ending_references():
    required=ending_rebuild.REFS
    if not (DATA/'next-year-active-eight-scenes.mp4').exists():return jsonify(error='Verified Scene 08 master is not yet ready'),409
    uploaded={}
    try:
        for f in request.files.getlist('reference'):
            name=Path(f.filename).stem
            if name not in required or name in uploaded:return jsonify(error='Select the five named references'),400
            raw=f.read(1600000)
            with Image.open(io.BytesIO(raw)) as pic:
                if pic.width*pic.height>5000000:return jsonify(error='Reference dimensions too large'),400
                uploaded[name]=ImageOps.fit(pic.convert('RGB'),(720,1280))
    except Exception:return jsonify(error='Invalid image'),400
    if set(uploaded)!=required:return jsonify(error='Select all five named references'),400
    with LOCK:
        if any((DATA/f'ending-ref-{n}.jpg').exists() for n in required):return jsonify(error='References already accepted'),409
        for name,img in uploaded.items():img.save(DATA/f'ending-ref-{name}.jpg',quality=92)
        threading.Thread(target=ending_rebuild.shots,args=(api,DATA),daemon=True).start()
    return jsonify(message='References accepted. Rendering Scene 09.')
@app.post('/api/ending-assemble')
def ending_assemble():
    if not all((DATA/f'ending-new-{s[0]}.mp4').exists() for s in ending_rebuild.SHOTS):return jsonify(error='Wait for all shots to finish'),409
    body=request.get_json(silent=True) or {};opts={}
    try:
        for name,spec in body.items():
            if name not in {s[0] for s in ending_rebuild.SHOTS} or not isinstance(spec,dict):raise ValueError()
            opts[name]={'crop':bool(spec.get('crop',False))}
            if 'start' in spec:opts[name]['start']=float(spec['start'])
            if 'end' in spec:opts[name]['end']=float(spec['end'])
    except Exception:return jsonify(error='Invalid edit options'),400
    threading.Thread(target=ending_rebuild.assemble,args=(DATA,opts),daemon=True).start()
    return jsonify(message='Assembling Scene 09')
@app.get('/api/ending-reshoot')
def ending_reshoot():
    scene=DATA/'next-year-ending.mp4';combined=ending_rebuild.MASTER_DIR/ending_rebuild.MASTER_NAME;status=DATA/'ending-status.txt'
    return jsonify(status=status.read_text() if status.exists() else 'Awaiting reference artwork',url='/media/'+scene.name if scene.exists() else None,combined='/media/'+combined.name if combined.exists() else None,shots_ready=all((DATA/f'ending-new-{s[0]}.mp4').exists() for s in ending_rebuild.SHOTS))
@app.get('/archive')
def archive():return send_from_directory('static','archive.html')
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
    if name==ending_rebuild.MASTER_NAME:return send_from_directory(ending_rebuild.MASTER_DIR,name)
    if name in price_revision.NAMES and (DATA/'next-year-ending.mp4').exists():
        if (price_revision.DIR/name).exists():return send_from_directory(price_revision.DIR,name)
        return 'Corrected advertisement is being prepared',503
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
def produce_opening():
    status=DATA/'scene1-status.txt'
    def update(value):
        status.write_text(value);print('Opening sequence: '+value,flush=True)
    try:
        if (DATA/'next-year-opening.mp4').exists():update('Ready');return
        if not (DATA/'opening-test.mp4').exists():update('First shot unavailable');return
        target=DATA/'scene1-reaction.mp4'
        path=DATA/'scene1-reaction.json'
        if not target.exists():
            update('Generating Michael’s reaction')
            # Each task ID is persisted before submission; an interrupted request is not retried automatically.
            if not path.exists():
                frame=DATA/'scene1-reaction-frame.jpg'
                scene_one.run(['-sseof','-0.16','-i',DATA/'opening-test.mp4','-frames:v','1','-q:v','3',frame])
                ref='data:image/jpeg;base64,'+base64.b64encode(frame.read_bytes()).decode()
                prompt='Continue the original scene with the exact same man, woman and bedroom. The man silently studies his phone, his expression changes from worry to disbelief. He closes his eyes slowly, takes a restrained breath and looks down in defeat. His wife remains asleep. Cinematic 3D dramatic storytelling, tiny realistic movements, cool night lighting, intimate steady camera, no dialogue or new elements.'
                job={'id':'scene1-reaction','title':'02 · Negative $67','prompt':prompt,'status':'QUEUED','created':time.time()}
                write(job);work(job,ref)
            else:
                for _ in range(180):
                    if target.exists():break
                    job=json.loads(path.read_text())
                    if job['status'] in ['ERROR','FAILED','CANCELED']:break
                    time.sleep(10)
            if not target.exists():update('Reaction shot failed or interrupted; review the shot library');return
        update('Editing banking notifications and sound design')
        scene_one.assemble(DATA)
        update('Ready')
    except Exception as e:
        update('Render error: '+type(e).__name__)
def produce_revision():
    import concurrent.futures
    final=DATA/'next-year-opening-sound.mp4'
    status=DATA/'scene1-v2-status.txt'
    def update(value):
        status.write_text(value);print('Revision: '+value,flush=True)
    def once_video(ident,title,prompt,ref):
        target=DATA/(ident+'.mp4')
        if target.is_file():return target
        path=DATA/(ident+'.json')
        if path.is_file():
            for _ in range(180):
                if target.is_file():return target
                j=json.loads(path.read_text())
                if j['status'] in ['ERROR','FAILED','CANCELED']:break
                time.sleep(10)
            raise RuntimeError(ident+' failed or interrupted; no duplicate generation')
        job={'id':ident,'title':title,'prompt':prompt,'status':'QUEUED','created':time.time()}
        write(job);work(job,ref)
        if not target.is_file():raise RuntimeError(ident+' did not render')
        return target
    try:
        if final.is_file():update('Ready · revised characters, voice, music and effects');return
        b64=os.getenv('REVISED_REFERENCE_B64','')
        if not b64:return
        reference=DATA/'revised-reference.jpg'
        if not reference.exists():reference.write_bytes(base64.b64decode(b64))
        (DATA/'reference.jpg').write_bytes(reference.read_bytes())
        update('Generating revised bedroom footage and original audio')
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            audio=pool.submit(audio_mix.stems,api,DATA)
            first=once_video('scene1-v2-first','01B · Sleepless at 3:17 AM (revised)','Cinematic mature 3D animated drama, maintain the exact older heavier-set man and older sleeping wife from this first frame. He is already awake, staring at the ceiling, exhausted and worried. Phone vibrates and he shifts his eyes toward it. Keep natural breathing, slow cinematic push-in, cold night lighting, no cuts, no text, wife remains asleep.','data:image/jpeg;base64,'+b64)
            frame=DATA/'scene1-v2-end.jpg'
            scene_one.run(['-sseof','-0.16','-i',first,'-frames:v','1','-q:v','3',frame])
            update('Generating revised reaction shot and soundtrack')
            once_video('scene1-v2-reaction','02B · Negative $67 (revised)','Continue the exact same older heavyset man, older sleeping wife and setting; he silently reacts to bad news on the phone. Brow furrows, eyes close slowly, weary breath, looks down in defeat. Keep same faces and proportions, subtle dramatic movement, intimate steady camera, no speech or cuts.','data:image/jpeg;base64,'+base64.b64encode(frame.read_bytes()).decode())
            voice,music=audio.result()
        update('Mixing music, internal dialogue and synchronized payment effects')
        revised=DATA/'next-year-opening-revised.mp4'
        if not revised.is_file():scene_one.assemble(DATA,'scene1-v2-first.mp4','scene1-v2-reaction.mp4',revised.name)
        audio_mix.mix(DATA,revised,voice,music,final)
        update('Ready · revised characters, voice, music and effects')
    except Exception as e:
        update('Revision incomplete: '+(str(e) if isinstance(e,RuntimeError) else type(e).__name__))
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
    # Active production reset: preserve opening and archived media, do not resume superseded scenes.
    if os.getenv('GAS_NEW_PUMPCARD_01'):threading.Thread(target=gas_rebuild.rebuild,args=(api,DATA),daemon=True).start()
    else:threading.Thread(target=gas_rebuild.pilot,args=(api,DATA),daemon=True).start()
    if all((DATA/f'shop-new-ref-{n}.jpg').exists() for n in ('open','counter','competition','phone')) and (DATA/'next-year-active-cut-reviewed.mp4').exists():threading.Thread(target=shop_rebuild.produce,args=(api,DATA),daemon=True).start()
    if (DATA/'next-year-active-through-shop-reviewed.mp4').exists():threading.Thread(target=ann_rebuild.produce,args=(api,DATA),daemon=True).start()
    if all((DATA/f'betray-new-{s[0]}.mp4').exists() for s in betray_rebuild.SHOTS) and (DATA/'betray-tmp-base.mp4').exists() and not (DATA/'next-year-active-five-scenes.mp4').exists():
        # Resume only the already-authorized edit after the mixer-formatting failure.
        threading.Thread(target=betray_rebuild.assemble,args=(DATA,{}),daemon=True).start()
    elif all((DATA/f'betray-ref-{n}.jpg').exists() for n in betray_rebuild.REFS) and not (DATA/'next-year-betrayal.mp4').exists():threading.Thread(target=betray_rebuild.shots,args=(api,DATA),daemon=True).start()
    if all((DATA/f'home-ref-{n}.jpg').exists() for n in home_rebuild.REFS) and not (DATA/'next-year-no-home.mp4').exists():threading.Thread(target=home_rebuild.shots,args=(api,DATA),daemon=True).start()
    if (DATA/'hope-status.txt').exists() and 'not have enough credits' in (DATA/'hope-status.txt').read_text().lower():
        threading.Thread(target=hope_rebuild.preview,args=(DATA,),daemon=True).start()
    elif all((DATA/f'hope-ref-{n}.jpg').exists() for n in hope_rebuild.REFS) and not (DATA/'next-year-hope.mp4').exists():threading.Thread(target=hope_rebuild.shots,args=(api,DATA),daemon=True).start()
    if (DATA/'next-year-comeback.mp4').exists() and (DATA/'next-year-active-eight-scenes.mp4').exists() and not (DATA/'comeback-reviewed.flag').exists():threading.Thread(target=comeback_rebuild.post_review,args=(DATA,),daemon=True).start()
    elif all((DATA/f'comeback-ref-{n}.jpg').exists() for n in comeback_rebuild.REFS) and not (DATA/'next-year-comeback.mp4').exists():threading.Thread(target=comeback_rebuild.shots,args=(api,DATA),daemon=True).start()
    if (DATA/'next-year-ending.mp4').exists() and not (ending_rebuild.MASTER_DIR/ending_rebuild.MASTER_NAME).exists():threading.Thread(target=price_revision.startup,args=(DATA,),daemon=True).start()
    elif all((DATA/f'ending-ref-{n}.jpg').exists() for n in ending_rebuild.REFS) and not (DATA/'next-year-ending.mp4').exists():threading.Thread(target=ending_rebuild.shots,args=(api,DATA),daemon=True).start()
if __name__=='__main__':
    threading.Thread(target=startup,daemon=True).start()
    app.run(host='0.0.0.0',port=int(os.getenv('PORT','8080')),threaded=True)
