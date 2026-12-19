import sys
from PIL import Image, ImageStat
for f in sys.argv[1:]:
    im = Image.open(f).convert('L')
    st = ImageStat.Stat(im)
    h = im.histogram(); n = sum(h)
    dark = sum(h[:12]) / n
    bright = sum(h[200:]) / n
    print(f"{f.split('/')[-1]:24s} mean={st.mean[0]:6.1f} p_dark={dark:.2f} p_bright={bright:.3f}")
