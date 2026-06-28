from PIL import Image, ImageDraw

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

yellow = (233, 245, 66, 255)
green  = (187, 212, 0, 255)
ink    = (42, 42, 42, 255)

# full-bleed rounded square (transparent corners) -> app-icon look
d.rounded_rectangle([(0, 0), (S-1, S-1)], radius=200, fill=yellow)
# subtle green inset border following the rounded edge
d.rounded_rectangle([(14, 14), (S-15, S-15)], radius=188, outline=green, width=22)

# faint sponge holes
for (x, y, r) in [(180,200,26),(840,820,30),(200,820,22),(840,200,22),(560,150,18),(300,560,18),(720,420,16)]:
    d.ellipse([x-r, y-r, x+r, y+r], fill=(0, 0, 0, 16))

# eyes
for cx in (384, 640):
    r = 66
    d.ellipse([cx-r, 448-r, cx+r, 448+r], fill=ink)

# smile (bottom arc)
d.arc([372, 470, 652, 700], start=20, end=160, fill=ink, width=58)

for size in (16, 32, 48, 128):
    img.resize((size, size), Image.LANCZOS).save(f"src/icons/icon{size}.png")
print("icons written")
