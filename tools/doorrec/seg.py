import numpy as np,subprocess,sys,glob,os
S=32000
def load(f):return np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-ac','1','-ar',str(S),'-f','f32le','-'],capture_output=True).stdout,np.float32)
db=lambda v:20*np.log10(v+1e-9)
def ev(x):
  h=160;n=len(x)//h;e=np.array([np.sqrt((x[i*h:i*h+h*2]**2).mean()) for i in range(n)]);fl=np.percentile(e,15);o=[];i=0
  while i<n:
    if e[i]>max(fl*5,e.max()*.05):
      j=i;gap=0;k=i
      while k<n and gap<24:
        if e[k]>max(fl*3,e[i:k+1].max()*.05):j=k;gap=0
        else:gap+=1
        k+=1
      o.append((i*h,(j+1)*h));i=k
    else:i+=1
  return o,fl
def desc(y):
  F=abs(np.fft.rfft(y*np.hanning(len(y)) if 0 else y))**2;f=np.fft.rfftfreq(len(y),1/S);t=F.sum();return F[f<250].sum()/t*100,F[(f>=250)&(f<1000)].sum()/t*100,F[f>=2000].sum()/t*100,(F*f).sum()/t
if __name__=='__main__':
  for f in sorted(glob.glob('src/*.mp3')):
    x=load(f);o,fl=ev(x);print(os.path.basename(f)[:-4],f'{len(x)/S:.1f}s floor {db(fl):.0f}')
    for a,b in o[:9]:
      y=x[a:b];lo,mi,hi,c=desc(y);print(f'   {a/S:.2f} +{(b-a)/S:.2f} pk {abs(y).max():.2f}@{np.argmax(abs(y))/S:.2f} <250 {lo:.0f}% mid {mi:.0f}% >2k {hi:.0f}% c{c:.0f}')
