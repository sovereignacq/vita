"""Standalone SVG generator. Coordinates traced approximately in the 1184px canon atlas reference space. No dependencies."""
from pathlib import Path
import xml.etree.ElementTree as E
from math import hypot
import argparse
NS='http://www.w3.org/2000/svg'; E.register_namespace('',NS)
COLORS={'rural':'#77734e','residential':'#626e78','urban':'#42566a','industrial':'#765c4d','hills':'#526c57','coastal':'#547d80'}
LAND=[[(24,85),(879,85),(885,105),(868,137),(880,160),(891,195),(875,222),(854,248),(850,278),(860,311),(843,347),(827,382),(838,414),(832,451),(820,481),(815,512),(795,550),(817,573),(808,601),(822,637),(850,664),(846,690),(870,723),(899,758),(889,783),(865,803),(851,839),(858,867),(881,900),(876,931),(861,955),(884,982),(891,1012),(878,1042),(850,1073),(851,1101),(836,1130),(806,1146),(779,1138),(752,1123),(727,1134),(701,1160),(670,1170),(624,1164),(583,1156),(550,1138),(520,1113),(496,1111),(465,1130),(433,1146),(396,1156),(353,1151),(318,1160),(285,1140),(260,1125),(232,1123),(199,1139),(166,1148),(130,1151),(99,1158),(63,1172),(24,1171)],[(927,119),(963,110),(1018,117),(1055,136),(1074,171),(1080,216),(1076,275),(1066,335),(1052,391),(1032,449),(1007,488),(975,504),(937,499),(905,484),(887,459),(885,424),(893,375),(900,326),(908,275),(913,225),(914,170)],[(864,585),(889,576),(918,584),(938,608),(952,641),(944,655),(912,662),(880,650),(866,629)],[(958,697),(980,692),(1002,709),(1018,745),(1028,800),(1030,860),(1024,923),(1014,985),(1000,1040),(980,1084),(956,1105),(934,1096),(915,1069),(908,1030),(915,981),(926,930),(938,876),(944,825),(944,775),(949,728)]]
DISTRICTS={
'Mesquite':('rural',(155,290),[(24,85),(350,85),(345,365),(24,410)]),'Lone Star':('rural',(520,247),[(350,85),(674,85),(674,450),(345,365)]),'North Borough':('urban',(760,241),[(674,85),(900,85),(900,420),(674,450)]),'Bell Basin':('rural',(265,514),[(24,410),(345,365),(465,450),(465,650),(24,690)]),'The Exchange':('urban',(700,467),[(465,450),(900,420),(900,650),(465,650)]),'Morrow':('residential',(560,636),[(465,650),(630,650),(660,775),(440,775)]),'Ash Courts':('residential',(480,700),[(440,650),(520,650),(520,725),(440,725)]),'Southworks':('industrial',(640,772),[(630,650),(900,650),(900,850),(660,850)]),'Lumen Hills':('hills',(140,750),[(24,690),(275,650),(310,850),(24,930)]),'Arcadia':('residential',(390,820),[(275,650),(440,775),(660,850),(500,940),(310,850)]),'Pacific Row':('residential',(295,1000),[(24,930),(310,850),(500,940),(500,1221),(24,1221)]),'Meridian':('residential',(555,969),[(500,940),(660,850),(650,1080),(500,1080)]),'Sterling Quay':('coastal',(755,914),[(660,850),(900,850),(900,1030),(650,1030)]),'Palma':('coastal',(705,1060),[(500,1080),(650,1030),(900,1030),(900,1221),(500,1221)]),'Crown Island':('coastal',(985,314),LAND[1]),'Iron Reach':('industrial',(903,562),LAND[2]),'Sable Key':('coastal',(987,852),LAND[3])}
# Shared track corridors, not verified service-line assignments.
RAIL=[[(162,352),(180,324),(211,278),(305,260),(350,253),(405,266),(465,268),(523,267),(635,282),(752,271),(765,260)],[(162,352),(218,345),(265,332),(265,410),(282,493),(301,499),(321,495),(345,535),(345,635),(405,648),(454,655),(558,655),(628,666)],[(502,522),(575,534),(629,539),(713,529),(752,533),(770,478),(770,345),(765,260)],[(770,345),(857,332),(932,327),(973,328),(992,337),(986,361)],[(752,533),(758,636),(815,633),(875,619),(902,618)],[(713,529),(713,762),(661,751),(558,655),(454,655),(350,755),(350,821),(210,839),(143,846),(132,797)],[(350,821),(359,838),(340,875),(340,908),(372,970),(307,1048)],[(372,970),(411,975),(500,980),(498,1062),(642,1078),(730,1073),(730,983),(790,931),(790,862),(767,843),(760,772),(713,772),(713,802)],[(790,931),(848,914),(914,897),(978,894),(990,872)]]
ROADS=[[(24,277),(210,277),(305,260),(475,270),(630,282),(816,272)],[(305,85),(305,260),(290,350),(325,450),(345,550),(300,700),(265,820),(305,1048),(300,1150)],[(24,478),(300,466),(460,450),(630,466),(820,455)],[(24,665),(345,650),(460,650),(630,666),(815,635),(902,618)],[(24,845),(275,825),(460,835),(640,850),(820,839)],[(24,1075),(300,1050),(500,1065),(640,1078),(730,1073),(880,1040),(990,1040)],[(475,85),(475,270),(460,450),(460,650),(460,835),(500,980)],[(635,85),(635,282),(630,466),(630,666),(640,850),(640,1078)],[(765,85),(765,260),(770,345),(857,332),(973,328),(992,337)],[(765,260),(770,478),(758,636),(760,772),(790,931),(914,897),(978,894)],[(640,770),(880,753),(960,753),(1010,770)],[(475,270),(630,466),(770,345)],[(460,650),(275,825),(120,1070)],[(630,666),(710,762),(790,839)],[(460,835),(555,925)],[(640,1078),(790,931)]]
CIVIC={'West Mercy':(454,655,'H'),'Exchange General':(752,533,'H'),'Crown Medical':(992,337,'H'),'Mesquite Clinic*':(190,255,'H'),'Sterling Courthouse*':(730,505,'C'),'Police HQ*':(720,480,'P'),'Iron Reach Jail':(886,600,'J'),'Container port*':(910,646,'I'),'Meridian Airport':(555,1010,'A'),'Sterling Zoo':(803,471,'Z'),'Quay Aquarium':(848,914,'Q'),'Bell Basin Range':(309,455,'R'),'Stadium':(678,735,'S'),'Wind farm':(140,264,'W'),'Sunset Pier':(302,1150,'F'),'Ferry terminal*':(849,885,'F')}

def build(path):
 root=E.Element('{'+NS+'}svg',width='1600',height='1500',viewBox='0 0 1600 1500')
 def add(p,tag,**kw):return E.SubElement(p,tag,{k.replace('_','-'):str(v) for k,v in kw.items()})
 def poly(p,pts,**kw):return add(p,'polygon',points=' '.join(f'{x},{y}' for x,y in pts),**kw)
 def line(p,pts,**kw):return add(p,'polyline',points=' '.join(f'{x},{y}' for x,y in pts),fill='none',stroke_linejoin='round',stroke_linecap='round',**kw)
 def txt(p,x,y,s,size=13,anchor='start',color='#f4e6c7',halo=True):
  t=add(p,'text',x=x,y=y,font_size=size,font_family='DejaVu Sans, sans-serif',fill=color,text_anchor=anchor,stroke='#14232e' if halo else 'none',stroke_width=3,paint_order='stroke',stroke_linejoin='round');t.text=s;return t
 add(root,'rect',width=1600,height=1500,fill='#101d28'); defs=add(root,'defs');clip=add(defs,'clipPath',id='land');
 for pts in LAND:poly(clip,pts)
 m=add(root,'g',transform='translate(35 30)'); groups={n:add(m,'g',id=n) for n in ['biomes_and_terrain','districts','waterways','roads_and_highways','elevated_rail_and_stations','ferry_routes','civic_and_landmarks','labels_and_legend']}
 g=groups['biomes_and_terrain'];add(g,'rect',x=24,y=85,width=1136,height=1136,fill='#183d50',stroke='#637b85');
 for pts in LAND:poly(g,pts,fill='#65706c',stroke='#b0b69a',stroke_width=2)
 g=add(groups['districts'],'g',clip_path='url(#land)')
 for name,(zone,pos,pts) in DISTRICTS.items():poly(g,pts,fill=COLORS[zone],stroke='#b2b4a1',stroke_width=1,stroke_dasharray='4 4')
 # Park and preserve outlines
 for pts in [[(975,205),(1018,209),(1010,298),(970,295)],[(46,535),(130,534),(146,570),(138,650),(47,649)],[(58,714),(144,711),(150,760),(133,827),(48,825)]]:poly(g,pts,fill='#365d4a',stroke='#8fc3a2',stroke_width=2)
 g=groups['waterways'];add(g,'path',d='M145 581 Q165 560 204 562 Q247 546 285 560 Q324 575 303 606 Q278 640 225 650 Q178 650 151 633 Q126 614 145 581Z',fill='#24566b',stroke='#75a1a7');add(g,'path',d='M295 569 Q340 545 390 552 T490 587 Q540 605 585 607 Q626 637 660 611 T750 583 Q790 579 818 554',fill='none',stroke='#24566b',stroke_width=16,stroke_linecap='round')
 g=groups['roads_and_highways'];
 for pts in ROADS:line(g,pts,stroke='#14232e',stroke_width=5);line(g,pts,stroke='#d4b16b',stroke_width=2.5)
 g=groups['elevated_rail_and_stations'];
 for pts in RAIL:line(g,pts,stroke='#16232c',stroke_width=5);line(g,pts,stroke='#df879f',stroke_width=2.6)
 # Station placeholders distributed along traced corridor lengths, exactly 107, not canon locations.
 seg=[(a,b,hypot(b[0]-a[0],b[1]-a[1])) for r in RAIL for a,b in zip(r,r[1:])];total=sum(s[2] for s in seg)
 for i in range(107):
  d=(i+.5)*total/107
  for a,b,l in seg:
   if d<=l:break
   d-=l
  f=d/l;add(g,'circle',id=f'provisional_station_{i+1:03}',cx=a[0]+f*(b[0]-a[0]),cy=a[1]+f*(b[1]-a[1]),r=2.8,fill='#fff0d6',stroke='#9e4768',stroke_width=1)
 g=groups['ferry_routes'];
 for pts in [[(849,885),(915,770),(968,490)],[(849,885),(900,920),(946,925)]]:line(g,pts,stroke='#81d7dc',stroke_width=2,stroke_dasharray='7 6')
 g=groups['civic_and_landmarks'];
 for name,(x,y,k) in CIVIC.items():
  add(g,'rect',x=x-7,y=y-7,width=14,height=14,rx=3,fill='#a64f64' if k=='H' else '#253747',stroke='#e8c88a');txt(g,x,y+3,k,9,'middle',halo=False)
 g=groups['labels_and_legend'];txt(g,24,44,'VITA / PORT STERLING',34);txt(g,25,66,'WORLD ATLAS  •  32 × 32 KM  /  1,024 KM²',14);txt(g,1150,65,'N ↑',23,'end')
 for name,(zone,(x,y),pts) in DISTRICTS.items():txt(g,x,y,name.upper(),13,'middle')
 for x,y,s in [(215,610,'Bell Lake'),(580,590,'Sterling River'),(860,375,'The Sound'),(898,966,'Sterling Bay'),(993,250,'Crown Park'),(90,575,'Bell Shore'),(95,785,'Lumen Ridge')]:txt(g,x,y,s,11,'middle','#c7e5df')
 # Civic index keeps dense downtown labels from colliding.
 txt(g,1190,100,'CIVIC INDEX',19)
 for i,(name,(x,y,k)) in enumerate(CIVIC.items()):txt(g,1190,130+i*23,f'{k}  {name}',13)
 txt(g,1190,530,'DISTRICT CHARACTER',18)
 for i,(k,c) in enumerate(COLORS.items()):add(g,'rect',x=1190,y=550+i*26,width=18,height=15,fill=c,stroke='#aab1a5');txt(g,1218,562+i*26,k.title(),14)
 txt(g,1190,735,'NETWORK LEGEND',18)
 for i,(c,s) in enumerate([('#d4b16b','Regional roads'),('#df879f','Elevated rail'),('#fff0d6','Station placeholder'),('#81d7dc','Ferry route'),('#8fc3a2','Protected land / park')]):add(g,'rect',x=1190,y=755+i*26,width=18,height=4,fill=c);txt(g,1218,762+i*26,s,13)
 for i,s in enumerate(['CANON TRACE / DRAFT','* Proposed facility position','107 provisional station markers','8 service lines / 144.5 km: canon targets','Service assignments not verified','District boundaries illustrative','Coastlines manually approximated']):txt(g,1190,940+i*23,s,12)
 for i in range(4):add(g,'rect',x=24+i*284,y=1260,width=284,height=9,fill='#e8c88a' if i%2==0 else '#647783')
 for i in range(5):txt(g,24+i*284,1290,f'{i*8} km',12,'middle')
 txt(g,24,1330,'SOURCE: supplied regional and transit atlases • north up • approximate vector trace',14);txt(g,24,1355,'Not survey-grade. Local streets and exact station / facility coordinates require source GIS data.',13)
 E.indent(root);E.ElementTree(root).write(path,encoding='utf-8',xml_declaration=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,default=Path(__file__).with_name('port_sterling_world_atlas.svg'));build(p.parse_args().output)
