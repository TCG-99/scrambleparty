#!/usr/bin/env python3
"""Generate character_<color>_shove.svg for every colour variant in the Kenney
New Platformer Pack characters.  The head/torso/face layers are lifted straight
from each colour's own idle SVG (so faces + palettes match automatically); only
the limbs and silhouette outline are new.

usage: make_shove.py <characters_dir> <out_dir>
"""
import math, re, sys, pathlib

SRC, OUT = map(pathlib.Path, sys.argv[1:3])
COLORS = ["beige", "green", "pink", "purple", "yellow"]
OUTLINE = "#353541"

# ---- pose -----------------------------------------------------------------
LEAN = 6                  # degrees, clockwise = leaning toward +x (facing right)
PIVOT = (64.2, 112.0)     # lean about the base of the torso
SHIFT = (-4.0, 1.0)       # keep hands + rear foot inside the 128px canvas
R = 5.95                  # limb radius (matches the pack's limbs)
OUT_W = 4.0               # outline thickness (matches the pack)

def xf(pt):
    a = math.radians(LEAN)
    x, y = pt[0] - PIVOT[0], pt[1] - PIVOT[1]
    return (PIVOT[0] + x*math.cos(a) - y*math.sin(a) + SHIFT[0],
            PIVOT[1] + x*math.sin(a) + y*math.cos(a) + SHIFT[1])

# anchors on the (un-leaned) torso, pushed through the same transform
SH_BACK, SH_PUSH = xf((46, 97)), xf((82, 97))   # one shoulder each side, under the helmet
HIP_REAR, HIP_FRONT = xf((52, 106)), xf((76, 106))

# limbs as polylines (final canvas coords).  tip = last point.
LIMBS = {
  "far_arm":    [SH_BACK, (38, 94), (28.5, 88)],     # free arm swung back
  "near_arm":   [SH_PUSH, (98, 94), (117, 92)],      # pushing arm, straight out
  "rear_leg":   [HIP_REAR, (44, 110), (35, 117.5)],
  "front_leg":  [HIP_FRONT, (82, 110), (89, 117.5)],
}

def pts(pl): return " ".join(f"{x:.2f},{y:.2f}" for x, y in pl)
def d(pl):   return "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in pl)

def parse(color):
    s = (SRC / f"character_{color}_idle.svg").read_text()
    grads = {}
    for gid, body in re.findall(r'id="(gradient\d)">(.*?)</linearGradient>', s, re.S):
        grads[gid] = re.findall(r'stop-color="(#[0-9A-Fa-f]{6})"', body)
    paths = re.findall(r"<path [^>]*/>", s)
    return grads, paths

def build(color):
    grads, paths = parse(color)
    base = grads["gradient1"][0]           # body colour
    shade_far = grads["gradient1"][1]      # darker "far side" limb colour
    shade_leg = grads["gradient0"][1]
    head = paths[5:]                       # visor .. highlight (idle layers 5+)
    out = []
    for p in head:
        # swap the smile for a flat, gritted "pushing" mouth
        m = re.match(r'<path stroke="none" fill="(#[0-9A-Fa-f]{6})" d="M71\.15 8[89]\.\d', p)
        if m:
            p = (f'<rect x="62" y="87.6" width="10.4" height="3" rx="1.5" '
                 f'transform="rotate(-5 67 89)" fill="{m.group(1)}"/>')
        out.append("    " + p)
    head_svg = "\n".join(out)
    torso = next(p for p in paths[5:] if 'M47.6 108.6' in p)
    torso_d = re.search(r' d="([^"]*)"', torso).group(1)

    def limb(name, fill):
        pl = LIMBS[name]
        return (f'<polyline points="{pts(pl)}" fill="none" stroke="{fill}" '
                f'stroke-width="{2*R}" stroke-linecap="round" stroke-linejoin="round"/>')

    def limb_outline(name):
        pl = LIMBS[name]
        return (f'<polyline points="{pts(pl)}" fill="none" stroke="{OUTLINE}" '
                f'stroke-width="{2*(R+OUT_W)}" stroke-linecap="round" stroke-linejoin="round"/>')

    tf = f"translate({SHIFT[0]} {SHIFT[1]}) rotate({LEAN} {PIVOT[0]} {PIVOT[1]})"
    defs = []
    for gid, cols in grads.items():
        if gid == "gradient2":
            defs.append(re.search(r'<linearGradient[^>]*id="gradient2">.*?</linearGradient>',
                                  (SRC / f"character_{color}_idle.svg").read_text(), re.S).group(0))
    # tail gradients for far limbs: tip = base colour, fading to shade at the shoulder/hip
    def grad(gid, a, b, c0, c1):
        return (f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" '
                f'x1="{b[0]:.2f}" y1="{b[1]:.2f}" x2="{a[0]:.2f}" y2="{a[1]:.2f}">'
                f'<stop offset="0" stop-color="{c0}"/><stop offset="1" stop-color="{c1}"/></linearGradient>')
    fa, fl = LIMBS["far_arm"], LIMBS["front_leg"]
    defs.append(grad("farArm", fa[0], fa[-1], base, shade_far))
    defs.append(grad("frontLeg", fl[0], fl[-1], base, shade_leg))

    svg = f'''<svg width="128" height="128" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
  <defs>
    {chr(10).join("    "+x for x in defs).strip()}
  </defs>
  <g id="shove">
    <!-- silhouette outline: leaned helmet + torso + all limbs, one flat colour so it unions -->
    <g fill="{OUTLINE}" stroke="{OUTLINE}" stroke-linejoin="round">
      <g transform="{tf}">
        <circle cx="64.15" cy="69.55" r="38.65" stroke="none"/>
        <path d="{torso_d}" stroke-width="{2*OUT_W}"/>
      </g>
      {limb_outline("far_arm")}
      {limb_outline("near_arm")}
      {limb_outline("rear_leg")}
      {limb_outline("front_leg")}
    </g>
    <!-- limbs (far side first, darker) -->
    {limb("far_arm", "url(#farArm)")}
    {limb("front_leg", "url(#frontLeg)")}
    {limb("rear_leg", base)}
    {limb("near_arm", base)}
    <!-- head, torso and face, taken from the idle sprite and leaned into the shove -->
    <g transform="{tf}">
{head_svg}
    </g>
  </g>
</svg>
'''
    return svg

OUT.mkdir(parents=True, exist_ok=True)
for c in COLORS:
    (OUT / f"character_{c}_shove.svg").write_text(build(c))
    print("wrote", c)
