import svgwrite as s, random, cairosvg
from pathlib import Path
p=Path('/mnt/data'); d=s.Drawing(str(p/'port_sterling_street_detail.svg'),debug=False,size=(1800,1500),viewBox='0 0 1800 1500'); random.seed(8)
colors={'bg':'#101e29','panel':'#24343b','parcel':'#39494a','walk':'#a9aa96','road':'#59656b','gold':'#e9c27b','rust':'#b66c48','rail':'#dc7598','water':'#214f63','text':'#f5eee0'}
def rect(g,x,y,w,h,c,**kw):g.add(d.rect((x,y),(w,h),fill=c,**kw))
def line(g,pts,c,w=2,**kw):g.add(d.polyline(pts,fill='none',stroke=c,stroke_width=w,**kw))
def txt(g,x,y,t,size=15,c=None,**kw):g.add(d.text(t,insert=(x,y),font_family='DejaVu Sans',font_size=size,fill=c or colors['text'],**kw))
def dot(g,x,y,r,c):g.add(d.circle((x,y),r,fill=c))
rect(d,0,0,1800,1500,colors['bg']); layers={n:d.g(id=n) for n in ['parcels_and_sidewalks','roads_and_alleys','building_footprints','elevated_rail_and_stations','street_props_and_parks','labels_and_legend']}
P,R,B,T,S,L=layers.values()
def panel(x,y,w,h):rect(P,x,y,w,h,colors['panel'],stroke='#697d80')
def road(pts,w=14,arterial=False):
 line(P,pts,colors['walk'],w+8);line(R,pts,colors['road'],w);line(R,pts,colors['gold'] if arterial else '#9ca4a4',1,stroke_dasharray='9 8')
 if arterial:
  for a,b in zip(pts,pts[1:]):
   if a[1]==b[1]:
    for off in [-w/4,w/4]:line(R,[(a[0],a[1]+off),(b[0],b[1]+off)],'#b3b8b6',.8,stroke_dasharray='7 8')
def rail(pts):
 line(T,pts,'#15232c',12);line(T,pts,colors['rail'],7);line(T,pts,'#f4c1cf',1)
 for a,b in zip(pts,pts[1:]):
  import math
  n=max(1,int(math.dist(a,b)/28))
  for i in range(n):
   f=(i+.5)/n; x=a[0]+(b[0]-a[0])*f;y=a[1]+(b[1]-a[1])*f;rect(T,x-3,y-3,6,6,'#e5d6c2')
def station(x,y):rect(T,x-39,y-12,78,24,'#813c5a',stroke='#f4c1cf');rect(T,x+28,y+12,12,24,'#b9a5a4');dot(T,x,y,5,'#fff1d2')
def building(x,y,w,h,c='#89958e'):rect(B,x,y,w,h,c,stroke='#18292e',stroke_width=1)
def tree(x,y):dot(S,x,y,4,'#71977b')
def label(x,y,t,size=13):
 txt(L,x,y,t,size,stroke=colors['bg'],stroke_width=3,font_weight='bold');txt(L,x,y,t,size,font_weight='bold')
def scale(x,y,px,m):line(L,[(x,y),(x+px,y)],colors['gold'],5);line(L,[(x,y-5),(x,y+5)],colors['gold']);line(L,[(x+px,y-5),(x+px,y+5)],colors['gold']);txt(L,x,y+19,'0',11);txt(L,x+px,y+19,str(m)+' m',11,text_anchor='end')
# Ash Courts source traced in normalized coordinates from supplied 1290x790 map area
panel(40,150,1080,700)
X=lambda x:40+x*1080/1290;Y=lambda y:150+(y-93)*700/790
for x in [10,135,245,385,505,640,750,995,1120,1240]:
 start=93 if x in [245,505,750,995,1240] else 390
 road([(X(x),Y(start)),(X(x+18 if x==245 else x),Y(883))],12)
for y in [260,395,520,650,765]:road([(X(0),Y(y)),(X(1290),Y(y-18))],20 if y==260 else 12,y==260)
road([(X(0),Y(810)),(X(500),Y(270))],12)
# 18 exact paired slabs based on source positions
for row,y in enumerate([292,420,550]):
 for col,x in enumerate([658,782,905]):
  for k in [0,45]:building(X(x+k),Y(y-row*0-col*5),14,55,colors['rust'])
  line(S,[(X(x+25),Y(y+65)),(X(x+25),Y(y-7))],'#b6b9a0',3)
  for yy in [y+8,y+45]:tree(X(x+27),Y(yy))
# source hospital and school
building(X(282),Y(304),59,54,'#a84f68');rect(S,X(350),Y(325),29,24,'#68777a');
for i in range(3):rect(S,X(350)+i*9,Y(325),7,18,'#d5d5c7')
building(X(1033),Y(795),50,13,'#397ea1');building(X(1033),Y(795),13,44,'#397ea1')
# surrounding parcels, schematic infill
for xa,xb in [(20,125),(145,235),(265,375),(395,495),(515,630),(1010,1110),(1135,1230)]:
 for ya,yb in [(410,505),(535,635),(665,750),(780,865)]:
  for i in range(3):
   for j in range(2):
    xx=X(xa+8+i*(xb-xa-10)/3);yy=Y(ya+8+j*35);rect(P,xx-3,yy-3,24,25,'#465758',stroke='#657575',stroke_width=.5);building(xx,yy,13,15);tree(xx+17,yy+17)
rail([(X(0),Y(259)),(X(249),Y(269)),(X(750),Y(257)),(X(1290),Y(240))]);rail([(X(249),Y(269)),(X(267),Y(525)),(X(0),Y(805))]);station(X(872),Y(251));dot(T,X(750),Y(257),6,'#f4e6c9')
label(X(280),Y(300),'WEST MERCY ER');label(X(350),Y(365),'Ambulance bays*',11);label(X(680),Y(220),'Entrance');label(X(850),Y(205),'Ash Courts station');label(X(660),Y(690),'ASH COURTS / 18 SLABS');label(X(1000),Y(780),'School');rect(S,X(550),Y(685),42,30,'#76877a',stroke=colors['gold'],stroke_dasharray='4 3');label(X(530),Y(735),'DIY skate lot*',11)
scale(65,825,123,200)
# three connected schematic panels, each 600x400m at 0.8 px/m
for idx,(name,sub) in enumerate([('02 / MORROW','Commercial corridor'),('03 / THE EXCHANGE','Viaduct and civic core'),('04 / STERLING QUAY','Marina and ferry terminal')]):
 x=1160 if idx==0 else 40+idx*570-570;y=150 if idx==0 else 925;w=600 if idx==0 else 540;h=430
 if idx==2:x=610
 panel(x,y,w,h);txt(L,x+14,y+25,name,19,colors['gold'],font_weight='bold');txt(L,x+14,y+46,sub+' • proposed layout',12)
 a=x+25;b=y+70; ww=w-50;hh=h-110
 if idx==2:rect(P,a+ww*.65,b,ww*.35,hh,colors['water'])
 for j in range(3):road([(a,b+35+j*100),(a+ww*(.63 if idx==2 else 1),b+35+j*100)],24 if j==1 else 13,j==1)
 for j in range(3 if idx!=2 else 2):road([(a+55+j*155,b),(a+55+j*155,b+hh)],14)
 for j in range(2):
  for k in range(3 if idx!=2 else 2):
   xx=a+75+k*155;yy=b+52+j*100
   for q in range(3):building(xx+q*28,yy,23,29,'#9b9989' if idx==0 else '#819aa5');tree(xx+q*28,yy+37)
   line(R,[(xx,yy+47),(xx+80,yy+47)],'#7c8584',6)
 rail([(a,b+135),(a+ww*(.63 if idx==2 else 1),b+135)]);station(a+140,b+135)
 for j in range(4):rect(R,a+55-10+j*5,b+119,3,32,'#e4dfce')
 if idx==0:
  label(a+75,b+48,'Storefronts*',11);label(a+230,b+148,'Bus stop*',11);rect(S,a+240,b+160,9,9,colors['gold']);label(a+75,b+248,'Corner store*',11);rect(S,a+390,b+170,75,40,'#68777a');label(a+390,b+225,'Parking*',11)
 elif idx==1:
  rect(S,a+215,b+112,105,44,'#647e72',stroke=colors['gold']);line(S,[(a+225,b+145),(a+240,b+120),(a+260,b+145)],'#e5d5ad',3);label(a+205,b+105,'Viaduct skate park*',11);label(a+75,b+248,'Civic frontage*',11)
 else:
  for j in range(4):rect(S,a+ww*.65,b+25+j*60,100,8,'#b4a68b');rect(S,a+ww*.65+20,b+36+j*60,35,8,'#e5e1d2')
  label(a+ww*.65-12,b+15,'Marina piers*',11);label(a+ww*.65-12,b+280,'Ferry slips*',11)
 scale(x+18,y+h-25,80,100)
# headers and legend
for g in layers.values():d.add(g)
txt(L,40,55,'VITA / STERLING BLOCK',38,colors['gold'],font_weight='bold');txt(L,40,88,'STREET-LEVEL DESIGN ATLAS  •  PORT STERLING  /  REV 0.1',18);txt(L,40,132,'01 / ASH COURTS — CANON-ANCHORED DETAIL',20,colors['gold'],font_weight='bold');txt(L,1710,55,'N ↑',25,colors['gold']);txt(L,1160,620,'CORRIDOR SEQUENCE',20,colors['gold'],font_weight='bold')
for i,t in enumerate(['Ash Courts / West Mercy','Morrow commercial corridor','The Exchange viaduct','Sterling Quay waterfront']):dot(L,1180,655+i*45,6,colors['rail']);txt(L,1200,660+i*45,t,16)
line(L,[(1180,655),(1180,790)],colors['rail'],2);txt(L,1160,825,'Sequence only — not a continuous surveyed route.',13)
txt(L,1180,955,'MAP KEY',20,colors['gold'],font_weight='bold')
for i,(c,t) in enumerate([(colors['rust'],'Canon residential slabs'),(colors['rail'],'Elevated rail / station'),(colors['road'],'Road / alley'),(colors['walk'],'Sidewalk'),('#71977b','Trees / public space'),('#89958e','Proposed building'),(colors['water'],'Water')]):rect(L,1180,975+i*30,24,13,c);txt(L,1215,987+i*30,t,14)
for i,t in enumerate(['* Proposed placement, not fixed canon.','Ash Courts traced approximately from raster.','Other panels are schematic, separately scaled.','Street widths and connections require GIS validation.']):txt(L,1180,1220+i*22,t,12)
txt(L,40,1440,'DESIGN DEVELOPMENT / NOT FOR SURVEY OR ENGINEERING SETOUT',15,colors['gold']);txt(L,40,1465,'Local streets target 12–18 m right-of-way; arterial sections and rail clearances require detailed engineering.',13)
d.save();cairosvg.svg2png(url=str(p/'port_sterling_street_detail.svg'),write_to=str(p/'port_sterling_street_detail.png'),output_width=3600,output_height=3000)
