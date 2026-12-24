# Ресторан между гостиницей и петлёй: контур дома в maps/tashkent.json (в выгрузке OpenStreetMap его ещё нет) — место по координатам с сайта ресторана.
# Запускать после gen.py: python3 tools/tashkent/novikov.py. Дерево и велостойка, стоявшие на этом месте, убираются.
import json
P='maps/tashkent.json'; d=json.load(open(P,encoding='utf8')); t=d['tc']; T,N,S0,L,D=(.0792,-.99686),(.99686,.0792),(172.3,311.9),35.6,21.5
at=lambda u,v:(S0[0]+T[0]*u+N[0]*v,S0[1]+T[1]*u+N[1]*v); R=[at(0,0),at(L,0),at(L,-D),at(0,-D)][::-1]; r=[]; x=z=0
for a,b in R: a,b=round(a*100),round(b*100); r+=[a-x,b-z]; x,z=a,b
t['b']['99000001']=[[r],{'l':2.0,'n':'NOVIKOV Cafe','b':'yes'}]
def on(px,pz): u=(px-S0[0])*T[0]+(pz-S0[1])*T[1]; v=(px-S0[0])*N[0]+(pz-S0[1])*N[1]; return -1<u<L+1 and -D-10.5<v<4.8
q=t['trees']; t['trees']=[c for i in range(0,len(q),5) if not on(q[i+1]/10,q[i+2]/10) for c in q[i:i+5]]
for k in ('rack','bench','lamp','bins','pot'): t[k]=[e for e in t[k] if not on(e[0],e[1])]
print('деревьев убрано',(len(q)-len(t['trees']))//5); open(P,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,separators=(',',':')))
