"""トップのキャッチコピーの写真（動画編集の画面）を、支給の画像（source.png）から切り出して webp にする。
使い方: python3 -I tools/catch/make_photo.py public/images/catch [EDSR_x2.pb]   （モデルを渡さなければ Lanczos で2倍。EDSR は2コアで4分ほど）
"""
import os
import sys

import cv2
from PIL import Image

out, model = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ""
img = cv2.imread(os.path.join(os.path.dirname(os.path.abspath(__file__)), "source.png"))
a = img[141:744, 780:1737]  # 写真のふち（にじんだ1px は入れない）
if model:
    s = cv2.dnn_superres.DnnSuperResImpl_create(); s.readModel(model); s.setModel("edsr", 2); b = s.upsample(a)
else:
    b = cv2.resize(a, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
for name, im, q in (("photo.webp", b, 80), ("photo-957.webp", a, 84)):
    Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)).save(os.path.join(out, name), "WEBP", quality=q, method=6)
    print(name, im.shape[1], im.shape[0], os.path.getsize(os.path.join(out, name)) // 1024, "KB")
