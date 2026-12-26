"""Log indicator brightness to CSV from a stationary webcam or a local video."""
import argparse
import csv
from datetime import datetime, timezone
from pathlib import Path
import time

def point(raw):
    try:
        x,y = map(float,raw.split(','))
        if 0 <= x <= 1 and 0 <= y <= 1:
            return x,y
    except ValueError:
        pass
    raise argparse.ArgumentTypeError('Use x,y between 0 and 1, e.g. 0.32,0.5')

def brightness(frame, xy):
    height,width = frame.shape[:2]
    side = min(width,height,max(3,round(min(height,width)/110)))
    x,y = [max(0,min(n-side,round(f*n-side/2))) for f,n in zip(xy,(width,height))]
    values=sorted(frame[y:y+side,x:x+side].max(axis=2).flatten().tolist(),reverse=True)
    count=(len(values)+3)//4
    return round(sum(values[:count])/count)

def main():
    import cv2
    parser=argparse.ArgumentParser(description=__doc__)
    sources=parser.add_mutually_exclusive_group(required=True)
    sources.add_argument('--camera',type=int,help='Webcam number, starting at 0')
    sources.add_argument('--video',type=Path,help='Local video file')
    parser.add_argument('--point',type=point,action='append',required=True)
    parser.add_argument('--seconds',type=float,help='Stop after this many seconds')
    parser.add_argument('--hz',type=float,default=5)
    parser.add_argument('--out',required=True,type=Path)
    a=parser.parse_args()
    if not 0 < a.hz <= 60 or (a.seconds is not None and not a.seconds>0):
        parser.error('Choose a positive duration and a sample rate above 0 and up to 60 Hz')
    if a.video and not a.video.is_file():
        parser.error('Use an existing video file')
    if a.out.exists():
        parser.error('Choose a new CSV file')
    cam=cv2.VideoCapture(str(a.video.resolve()) if a.video else a.camera)
    try:
        if not cam.isOpened():
            parser.error('Unable to open the source. Check camera permissions or video format.')
        start=time.monotonic()
        next_at=0
        with a.out.open('x',newline='',encoding='utf-8',buffering=1) as file:
            writer=csv.writer(file)
            writer.writerow(['seconds','capture_utc']+['point_'+str(i+1) for i in range(len(a.point))])
            index=0
            while True:
                ok,frame=cam.read()
                if not ok:
                    if a.video and index:
                        break
                    raise SystemExit('No frame available. Recording stopped.')
                t=time.monotonic()-start
                if a.video:
                    t=cam.get(cv2.CAP_PROP_POS_MSEC)/1000
                    if index and not t>0:
                        t=index/(cam.get(cv2.CAP_PROP_FPS) or 30)
                index+=1
                if a.seconds and t>=a.seconds:
                    break
                if t+.00001<next_at:
                    continue
                utc='' if a.video else datetime.now(timezone.utc).isoformat(timespec='milliseconds')
                writer.writerow([round(t,4),utc]+[brightness(frame,xy) for xy in a.point])
                next_at=(int((t+.00001)*a.hz)+1)/a.hz
    except KeyboardInterrupt:
        pass
    finally:
        cam.release()

if __name__=='__main__':
    main()
