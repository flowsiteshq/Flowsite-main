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
