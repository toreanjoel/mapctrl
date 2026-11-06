# python3 tools/contact-sheet.py out.jpg "Label=frame.png" ... — labelled 2-column review sheet
import sys
from PIL import Image, ImageDraw, ImageFont
out=sys.argv[1]; items=[a.split('=',1) for a in sys.argv[2:]]
W,H=640,333
try: font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22)
except: font=ImageFont.load_default()
cols=2; rows=(len(items)+1)//2
g=Image.new('RGB',(W*cols,H*rows),(16,18,22))
for i,(lab,f) in enumerate(items):
    im=Image.open(f).convert('RGB'); im=im.resize((W,int(im.height*W/im.width)))
    im=im.crop((0,(im.height-H)//2,W,(im.height-H)//2+H))
    x,y=(i%cols)*W,(i//cols)*H; g.paste(im,(x,y))
    d=ImageDraw.Draw(g); d.rectangle((x+8,y+8,x+16+d.textlength(lab,font=font),y+40),fill=(0,0,0)); d.text((x+12,y+11),lab,fill=(255,255,255),font=font)
g.save(out,quality=88); print(g.size)
