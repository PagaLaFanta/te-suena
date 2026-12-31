import sys,time,json,os,torch,soundfile as sf
torch.set_num_threads(4)
from qwen_tts import Qwen3TTSModel
src=sys.argv[1]; seed=int(sys.argv[2]); B=int(sys.argv[3]); NB=int(sys.argv[4])
T=[o for o in json.load(open(src)) if not os.path.exists(f"wav/{o['k']}.wav")]
T.sort(key=lambda o:(o['k'][0]!='f',o['k'][0]!='p',len(o['t'])))
for d in 'prf': os.makedirs('wav/'+d,exist_ok=True)
m=Qwen3TTSModel.from_pretrained('models/qb',device_map='cpu',dtype=torch.bfloat16)
_st=m.model.speech_tokenizer; _dec=_st.decode
def _trozos(x):
    W=[]
    for j in range(0,len(x),6): w,fs=_dec(x[j:j+6]); W+=list(w)
    return W,fs
_st.decode=_trozos
p=m.create_voice_clone_prompt(ref_audio='out/qwen-0.wav',ref_text='¡Bienvenidos a Te Suena! Dedos en los pulsadores... ¡empezamos!')
t0=time.time(); print('pendientes',len(T),flush=True)
L=[]; cur=[]
for o in T:  # ordenados por longitud: nº de frases x frase mas larga acotado para no agotar la memoria
    if cur and (len(cur)>=48 or (len(cur)+1)*len(o['t'])>1800): L.append(cur); cur=[]
    cur.append(o)
if cur: L.append(cur)
hechos=0
for i,b in enumerate(L[:4]):
    s=time.time(); torch.manual_seed(seed+i)
    cap=int(max(len(o['t']) for o in b)/15*12.5*1.7)+30
    w,sr=m.generate_voice_clone(text=[o['t'] for o in b],language=['Spanish']*len(b),voice_clone_prompt=p,max_new_tokens=cap)
    for o,x in zip(b,w): sf.write(f"wav/{o['k']}.tmp.wav",x,sr); os.replace(f"wav/{o['k']}.tmp.wav",f"wav/{o['k']}.wav")
    hechos+=len(b); print(f"LOTE {hechos}/{len(T)} n={len(b)} audio {sum(map(len,w))/sr:.0f}s en {time.time()-s:.0f}s total {(time.time()-t0)/60:.1f}min",flush=True)
print('FIN' if len(L)<=4 else 'SIGUE',flush=True)
