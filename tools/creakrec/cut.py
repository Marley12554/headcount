import numpy as np,sys,subprocess,base64,json; sys.path.insert(0,'/tmp'); import hunt
S=44100
def cut(i,a,b,rate=1.0,lo=180,hi=9000,name=''):
    x=np.fromfile(f'/tmp/fs/{i}.f32','f4').astype(float)[int(a*S):int(b*S)]
    if rate!=1: n=int(len(x)/rate); x=np.interp(np.arange(n)*rate,np.arange(len(x)),x)
    F=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/S); F*=1/np.sqrt(1+(lo/np.maximum(f,1))**6)*1/np.sqrt(1+(f/hi)**6); x=np.fft.irfft(F,len(x))
    u=int(.012*S); d=int(.16*S); x[:u]*=np.linspace(0,1,u); x[-d:]*=np.cos(np.linspace(0,np.pi/2,d))**1.5
    w=int(.05*S); r=np.sqrt(np.convolve(x**2,np.ones(w)/w,'same')); r0=np.convolve(r,np.ones(int(.25*S))/int(.25*S),'same')+1e-6  # the level evened a little, so one creak isn't twice another
    x=x*(np.max(r0)/np.maximum(r0,np.max(r0)*.25))**.35; r=np.sqrt(np.convolve(x**2,np.ones(w)/w,'same')).max(); return np.clip(x/r*.16,-.98,.98)
C={
 'long0':(613945,.22,1.95,.9),'long1':(546994,8.15,9.95,1.0),'long2':(766155,10.2,11.7,.9),
 'metal0':(546994,4.25,5.25,1.0),'metal1':(336888,.75,2.1,1.0),'metal2':(546994,1.15,2.1,1.12),
 'wood0':(200337,16.75,18.15,1.0),'wood1':(613945,.25,1.6,1.12),'wood2':(766155,8.6,9.9,1.1),
}
out={}
for k,v in C.items():
    x=cut(*v); x.astype('f4').tofile(f'/tmp/cr/new_{k}.f32'); j=hunt.judge(x); print(k,round(len(x)/S,2),{a:round(float(b),2) for a,b in j.items()},'peak',round(np.abs(x).max(),2)); out[k]=x
