"""Private production QA: frame contact sheets for each generated shot."""
from pathlib import Path
import subprocess,threading
from PIL import Image,ImageDraw,ImageFont
from scene_one import FONT
LOCK=threading.Lock()
SHOTS=[
 ('Ending: mansion','ending-new-mansion.mp4'),('Ending: exwife','ending-new-exwife.mp4'),('Ending: response','ending-new-response.mp4'),('Ending: handoff','ending-new-handoff.mp4'),('Ending: door','ending-new-door.mp4'),
 ('Comeback: call','comeback-new-call.mp4'),('Comeback: crowd','comeback-new-crowd.mp4'),('Comeback: sale','comeback-new-sale.mp4'),('Comeback: smile','comeback-new-smile.mp4'),
 ('Hope: prayer','hope-new-prayer.mp4'),('Hope: scroll','hope-new-scroll.mp4'),('Hope: hope','hope-new-hope.mp4'),
 ('Home loss: arrival','home-new-arrival.mp4'),('Home loss: officer','home-new-officer.mp4'),('Home loss: plea','home-new-plea.mp4'),('Home loss: leaving','home-new-leaving.mp4'),('Home loss: car','home-new-car.mp4'),
 ('Betrayal: arrival','betray-new-arrival.mp4'),('Betrayal: reveal','betray-new-reveal.mp4'),('Betrayal: confrontation','betray-new-confrontation.mp4'),('Betrayal: call','betray-new-call.mp4'),('Betrayal: reaction','betray-new-reaction.mp4'),
 ('New anniversary: arrival','ann-new-arrival.mp4'),('New anniversary: anniversary','ann-new-anniversary.mp4'),('New anniversary: dinner','ann-new-dinner.mp4'),('New anniversary: noodles','ann-new-noodles.mp4'),('New anniversary: embarrassed','ann-new-embarrassed.mp4'),('New anniversary: reassure','ann-new-reassure.mp4'),('New anniversary: last-year','ann-new-last-year.mp4'),('New anniversary: promise','ann-new-promise.mp4'),('New anniversary: departure','ann-new-departure.mp4'),('New anniversary: alone','ann-new-alone.mp4'),
 ('New shop: open','shop-new-open.mp4'),('New shop: wait','shop-new-wait.mp4'),('New shop: competition','shop-new-competition.mp4'),('New shop: listen','shop-new-listen.mp4'),('New shop: reply','shop-new-reply.mp4'),('New shop: reaction','shop-new-reaction.mp4'),
 ('Reshoot: card reader','gas-new-pumpcard.mp4'),('Reshoot: console','gas-new-console.mp4'),('Reshoot: Michael orders','gas-new-michael-order.mp4'),('Reshoot: cashier replies','gas-new-cashier.mp4'),('Reshoot: Michael replies','gas-new-michael-reply.mp4'),('Reshoot: fuel pump','gas-new-fuel.mp4'),('Reshoot: driver','gas-new-driver.mp4'),
 ('Reshoot: cashier native dialogue','gas-v2-cashier-dialogue.mp4'),
 ('Bedroom: awake','scene1-v2-first.mp4'),('Bedroom: reaction','scene1-v2-reaction.mp4'),
 ('Gas: card reader','gas-video-pump-card.mp4'),('Gas: center console','gas-video-console.mp4'),('Gas: cashier','gas-video-cashier.mp4'),('Gas: fuel pump','gas-video-pump-gas.mp4'),
 ('Shop: unlocking','shop-video-open.mp4'),('Shop: waiting','shop-video-wait.mp4'),('Shop: competition','shop-video-competitor.mp4'),('Shop: phone call','shop-video-phone.mp4'),('Shop: reaction','shop-video-reaction.mp4'),('Anniversary: wide','ann-video-wide.mp4'),('Anniversary: wife','ann-video-wife.mp4'),('Anniversary: Michael','ann-video-man.mp4'),('Anniversary: doorway motion','ann-motion-door.mp4'),('Anniversary: alone motion','ann-motion-alone.mp4')]
def sheet(data,index):
    data=Path(data);label,name=SHOTS[index];source=data/name;target=data/(f'qa-v10-{index}.jpg')
    if not source.is_file():raise FileNotFoundError(name)
    if target.exists() and target.stat().st_mtime>=source.stat().st_mtime:return target
    with LOCK:
        if target.exists() and target.stat().st_mtime>=source.stat().st_mtime:return target
        # 10 evenly sampled frames at half-second intervals; a visual check, not a guarantee.
        work=data/'qa-work';work.mkdir(exist_ok=True)
        for p in work.glob('frame-*.jpg'):p.unlink()
        duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(source)]).decode().strip());fps=10/duration
        subprocess.run(['ffmpeg','-nostdin','-y','-hide_banner','-loglevel','error','-i',str(source),'-vf',f'fps={fps},scale=200:356:force_original_aspect_ratio=decrease,pad=200:356:(ow-iw)/2:(oh-ih)/2','-frames:v','10',str(work/'frame-%02d.jpg')],check=True,timeout=60)
        frames=sorted(work.glob('frame-*.jpg'));canvas=Image.new('RGB',(1060,790),'#10151e');d=ImageDraw.Draw(canvas)
        for i,p in enumerate(frames):
            x=10+(i%5)*210;y=8+(i//5)*390
            canvas.paste(Image.open(p),(x,y));d.text((x+5,y+360),f'{i/fps:.1f}s',font=ImageFont.truetype(FONT,17),fill='white')
        canvas.save(target,quality=88)
        return target
