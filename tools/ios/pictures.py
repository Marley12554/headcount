# One line for each picture: its shape, how much of it is lit, and the box the lit part fills, as shares of the picture.
# (The turn prompt left over in a corner is a small box low on the left of a black picture turned sideways.)
# usage: python3 pictures.py <folder>
import glob, os, struct, subprocess, sys, tempfile
for f in sorted(glob.glob(sys.argv[1] + '/*.png'), key=os.path.getmtime):
    b = tempfile.mktemp(suffix='.bmp')
    subprocess.run(['sips', '-s', 'format', 'bmp', '-Z', '300', f, '--out', b], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    d = open(b, 'rb').read(); os.remove(b)
    off, = struct.unpack_from('<I', d, 10); w, h = struct.unpack_from('<ii', d, 18); n = struct.unpack_from('<H', d, 28)[0] // 8; row = (w * n + 3) // 4 * 4; H = abs(h)
    lit = [(x, y) for y in range(H) for x in range(w) if max(d[off + (H - 1 - y if h > 0 else y) * row + x * n: off + (H - 1 - y if h > 0 else y) * row + x * n + 3]) > 70]
    # the bar at the bottom of an iPhone's screen and the clock at the top are always there: say what's lit without them too
    mid = [(x, y) for x, y in lit if not (abs(x / w - 0.5) < 0.2 and y / H > 0.94)]
    box = lambda p: '%d-%d%% across, %d-%d%% down' % (100 * min(x for x, _ in p) / w, 100 * (max(x for x, _ in p) + 1) / w, 100 * min(y for _, y in p) / H, 100 * (max(y for _, y in p) + 1) / H) if p else 'nothing'
    print(f'{os.path.basename(f):34} {"sideways" if w > H else "upright"}  lit {100 * len(lit) / (w * H):5.1f}%  {box(mid)}')
