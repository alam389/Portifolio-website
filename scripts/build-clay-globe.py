# Models the clay globe from the rasters in public/globe/.
# Run from the repo root:
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/build-clay-globe.py
# Optional: -- --blend <file.blend> to keep a copy that can be opened in Blender,
# and --only <region id> to rebuild one region.
#
# Outputs in public/globe/clay/, for the world and for each region:
#   <id>.glb            positions only; radius 1 is sea level
#   <id>-surface.webp   equirectangular over the mesh's bounds, north at the top:
#                       R, G = east and north parts of the surface normal
#                       (0.5 + 0.5 * n), B = occlusion (1 = open sky)
#
# LAND, SHORE and EXAGGERATION also place the pins in src/components/JourneyGlobe.tsx:
# a point `m` metres up sits at 1 + LAND + SHORE + m * EXAGGERATION / EARTH_M.
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

SRC = Path("public/globe").resolve()
OUT = SRC / "clay"
EARTH_M = 6_371_000
EARTH_KM = EARTH_M / 1000
KM_PER_DEG = EARTH_KM * np.pi / 180
ELEVATION_MAX_M = 6400

LAND = 0.0009
SHORE = 0.0002
EXAGGERATION = 9
SEABED = 0.0025
EDGE_DEG = 0.9
BLEND_DEG = 2.0
SMALL_LAKE_KM2 = 15_000
LAKE_RIM_KM = 2.5
GRID = 32768

WORLD = {
    "id": "world", "west": -180, "south": -90, "east": 180, "north": 90,
    "upscale": 1, "min_lake_km2": 2500, "river_px": 1, "shoulder_km": 22,
    "plains": [(1, 14)], "mask_px": 0.8, "coast_px": 0.7, "shading": 1.9, "faces": 165_000,
    # Lossy WebP halves the resolution of colour, and so of the normals' direction.
    # Regions are stored at twice their detail and don't mind; the world would.
    "quality": None,
}
REGION = {
    "upscale": 2, "min_lake_km2": 1100, "river_px": 2, "shoulder_km": 10,
    "plains": [(2, 28), (6, 20)], "mask_px": 1.1, "coast_px": 1.8, "shading": 1.25, "faces": 90_000, "quality": 90,
    "step": 0.025,
}

# The Banff close-up looks at ground south of its tile. That strip takes its shape
# from the world raster, and its fine ridges are borrowed from the Rockies
# `shift` degrees (lng, lat) away, so they are plausible rather than surveyed.
EXTEND = {"westlock-county-ab": {"south": 43.0, "shift": (-5.0, 5.5), "faces": 120_000}}


# ---------- Rasters (row 0 is the south edge) ----------


def load(path):
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[..., 0]


NEAR_LOSSLESS = """
const [from, to] = process.argv.slice(1);
require("sharp")(from).removeAlpha()
  .webp({ nearLossless: true, quality: 20, effort: 6 }).toFile(to)
  .catch((e) => { console.error(e); process.exit(1); });
"""


def save(path, rgb, quality):
    """Writes a WebP; no quality means near-lossless, through the repo's sharp."""
    h, w, _ = rgb.shape
    img = bpy.data.images.new(path.stem, w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    px = np.ones((h, w, 4), dtype=np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    if quality:
        img.file_format = "WEBP"
        img.save(filepath=str(path), quality=quality)
    else:
        with tempfile.TemporaryDirectory() as folder:
            png = Path(folder) / "surface.png"
            img.file_format = "PNG"
            img.save(filepath=str(png))
            subprocess.run(["node", "-e", NEAR_LOSSLESS, str(png), str(path)], check=True)
    bpy.data.images.remove(img)


def pad(a, r, axis, wrap):
    width = [(0, 0), (0, 0)]
    width[axis] = (r, r)
    return np.pad(a, width, mode="wrap" if wrap and axis == 1 else "edge")


def gauss(a, sigma, wrap=False):
    r = max(1, int(np.ceil(sigma * 3)))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        p = pad(a, r, axis, wrap)
        n = a.shape[axis]
        out = np.zeros_like(a, dtype=np.float32)
        for i, weight in enumerate(k):
            out += np.float32(weight) * (p[i : i + n] if axis == 0 else p[:, i : i + n])
        a = out
    return a


def box(a, r, wrap):
    n = 2 * r + 1
    for axis in (0, 1):
        p = np.cumsum(pad(a, r, axis, wrap), axis=axis, dtype=np.float64)
        p = np.concatenate([np.zeros_like(p.take([0], axis)), p], axis=axis)
        hi = p[n:] if axis == 0 else p[:, n:]
        lo = p[:-n] if axis == 0 else p[:, :-n]
        a = (hi - lo) / n
    return a


def smooth_plains(a, r, noise, wrap):
    """Guided filter: flattens anything quieter than `noise`, keeps ridges."""
    mean = box(a, r, wrap)
    var = np.maximum(box(a.astype(np.float64) ** 2, r, wrap) - mean**2, 0)
    k = var / (var + noise**2)
    return (box(k, r, wrap) * a + box((1 - k) * mean, r, wrap)).astype(np.float32)


def upsample(a, n):
    if n == 1:
        return a
    h, w = a.shape
    y = (np.arange(h * n) + 0.5) / n - 0.5
    x = (np.arange(w * n) + 0.5) / n - 0.5
    return gauss(bilinear(a, x[None, :], y[:, None], False), 0.35 * n)


def bilinear(grid, x, y, wrap):
    h, w = grid.shape
    x0, y0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = (x - x0).astype(np.float32), (y - y0).astype(np.float32)

    def at(ix, iy):
        ix = ix % w if wrap else np.clip(ix, 0, w - 1)
        return grid[np.clip(iy, 0, h - 1), ix]

    low = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
    high = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
    return low * (1 - fy) + high * fy


# ---------- Water ----------


def grow(mask, r, wrap):
    return box(mask.astype(np.float32), r, wrap) > 0.5 / (2 * r + 1) ** 2


def components(mask, area, wrap):
    """Total area of the connected patch each True pixel belongs to."""
    parent, runs, previous = [], [], []

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for y in range(mask.shape[0]):
        edges = np.flatnonzero(np.diff(np.concatenate([[0], mask[y].astype(np.int8), [0]])))
        row, j = [], 0
        for start, end in zip(edges[::2].tolist(), edges[1::2].tolist()):
            label = len(parent)
            parent.append(label)
            while j < len(previous) and previous[j][1] <= start:
                j += 1
            k = j
            while k < len(previous) and previous[k][0] < end:
                parent[root(previous[k][2])] = root(label)
                k += 1
            row.append((start, end, label))
            runs.append((y, start, end, label))
        if wrap and len(row) > 1 and row[0][0] == 0 and row[-1][1] == mask.shape[1]:
            parent[root(row[0][2])] = root(row[-1][2])
        previous = row

    total = {}
    for y, start, end, label in runs:
        total[root(label)] = total.get(root(label), 0) + (end - start) * area[y]
    out = np.zeros(mask.shape, dtype=np.float32)
    for y, start, end, label in runs:
        out[y, start:end] = total[root(label)]
    return out


def open_water(land, spec, area, wrap):
    """Seas and sizeable lakes, without rivers and ponds."""
    water = ~land
    r = spec["river_px"]
    core = water & ~grow(land, r, wrap)
    kept = components(core, area, wrap) > spec["min_lake_km2"] * 0.35
    wide = grow(core & kept, r + 1, wrap) & water
    return wide & (components(wide, area, wrap) > spec["min_lake_km2"])


def distance_km(target, km_x, km_y, reach, wrap):
    """Distance to the nearest True pixel by jump flooding, up to ~2 * reach px."""
    h, w = target.shape
    far = 1e4
    dx = np.where(target, 0, far).astype(np.float32)
    dy = np.where(target, 0, far).astype(np.float32)
    best = np.hypot(dx * km_x, dy * km_y)
    step = reach
    while step >= 1:
        for sy in (-step, 0, step):
            for sx in (-step, 0, step):
                if not sx and not sy:
                    continue
                cx = np.roll(dx, (sy, sx), (0, 1)) + sx
                cy = np.roll(dy, (sy, sx), (0, 1)) + sy
                if sy > 0:
                    cy[:sy] = far
                elif sy < 0:
                    cy[sy:] = far
                if not wrap and sx > 0:
                    cx[:, :sx] = far
                elif not wrap and sx < 0:
                    cx[:, sx:] = far
                d = np.hypot(cx * km_x, cy * km_y)
                closer = d < best
                best = np.where(closer, d, best)
                dx = np.where(closer, cx, dx)
                dy = np.where(closer, cy, dy)
        step //= 2
    return best


# ---------- Terrain ----------


class Terrain:
    def __init__(self, spec, world=None):
        self.spec = spec
        self.bounds = tuple(spec[k] for k in ("west", "south", "east", "north"))
        west, south, east, north = self.bounds
        self.wrap = world is None
        prefix = f"regions/{spec['id']}-" if world else ""
        relief = load(SRC / f"{prefix}relief.webp")
        metres = load(SRC / f"{prefix}elevation.webp") * ELEVATION_MAX_M

        h, w = relief.shape
        if "tile_south" in spec:
            relief, metres = self.extend(relief, metres, world)
            h, w = relief.shape
        lat = south + (np.arange(h) + 0.5) * (north - south) / h
        area = (east - west) / w * (north - south) / h * KM_PER_DEG**2 * np.cos(np.radians(lat))
        self.raw = (relief, metres)
        water = open_water(relief > 0.15, spec, area, self.wrap)

        for r, noise in spec["plains"]:
            metres = smooth_plains(metres, r, noise, self.wrap)

        n = spec["upscale"]
        metres = upsample(metres, n)
        lakes = water & (components(water, area, self.wrap) < SMALL_LAKE_KM2)
        lakes = upsample(grow(lakes, 1, self.wrap).astype(np.float32), n) > 0.5
        land = upsample(gauss((~water).astype(np.float32), spec["mask_px"], self.wrap), n) > 0.5
        h, w = land.shape
        self.lat = south + (np.arange(h) + 0.5) * (north - south) / h
        self.km_y = (north - south) / h * KM_PER_DEG
        self.km_x = np.maximum(
            (east - west) / w * KM_PER_DEG * np.cos(np.radians(self.lat)), 0.05
        )[:, None]

        inland = distance_km(~land, self.km_x, self.km_y, 16, self.wrap)
        offshore = distance_km(land, self.km_x, self.km_y, 16, self.wrap)
        shore = np.clip(inland, 0, 200) - np.clip(offshore, 0, 200)
        shore -= np.sign(shore) * self.km_y / 2
        shore = gauss(shore.astype(np.float32), spec["coast_px"], self.wrap)

        # Small lakes lie flat in the plain: a narrow rim in the mesh, none in the
        # shading. A full shoulder down to sea level makes them look like craters.
        rim = max(LAKE_RIM_KM, self.km_y)
        to_lake = distance_km(~land & lakes, self.km_x, self.km_y, 16, self.wrap)
        to_sea = distance_km(~land & ~lakes, self.km_x, self.km_y, 16, self.wrap)
        by_lake = to_lake < to_sea
        coast = np.where(by_lake, np.clip(to_sea, 0, 200), shore)
        t = np.clip(coast / spec["shoulder_km"], 0, 1)
        shoulder = np.sin(t * np.pi / 2)
        rise = t * t * (3 - 2 * t)
        self.filled = ((LAND + SHORE) * shoulder + metres * EXAGGERATION / EARTH_M * rise).astype(np.float32)
        ground = self.filled * np.where(by_lake, np.clip(shore / rim, 0, 1), 1)
        # Same slope either side of the waterline, or the outline follows the grid.
        slope = np.where(by_lake, self.filled / rim, (LAND + SHORE) * np.pi / 2 / spec["shoulder_km"])
        depth = np.clip(-shore * slope, 0, SEABED)
        self.shore = shore
        self.height = np.where(shore > 0, ground, -depth).astype(np.float32)
        self.surface()
        if world:
            self.blend(world)

    def extend(self, relief, metres, world):
        west, south, east, north = self.bounds
        tile_south = self.spec["tile_south"]
        h, w = relief.shape
        ppd = h / (north - tile_south)
        rows = int(round((tile_south - south) * ppd))
        lng = (west + (np.arange(w) + 0.5) * (east - west) / w)[None, :]
        lat = (south + (np.arange(rows + h) + 0.5) / ppd)[:, None]
        coarse_relief, coarse = (gauss(world.sample(g, lng, lat).astype(np.float32), 3) for g in world.raw)

        # Fine ridges, scaled to a constant strength, and how strong they should be.
        base = gauss(metres, 5)
        fine = metres - base
        strength = np.sqrt(gauss(fine**2, 14)) + 12
        rough = lambda a: np.sqrt(np.maximum(gauss((a - gauss(a, 14)) ** 2, 22), 0))
        ratio = np.median((strength / np.maximum(rough(base), 1))[strength > 60])
        dx, dy = self.spec["shift"]
        x = np.arange(w) + dx * w / (east - west)
        x = np.abs(x).round().astype(int).clip(0, w - 1)
        y = np.arange(rows + h) - rows + dy * ppd
        y = (h - 1 - np.abs(h - 1 - y)).round().astype(int).clip(0, h - 1)
        ridges = np.clip(fine / np.maximum(strength, 70), -3, 3)[y[:, None], x[None, :]]
        made = coarse + ridges * np.clip(rough(coarse) * ratio - 12, 0, 420)

        k = np.clip((lat - tile_south) / 0.6, 0, 1).astype(np.float32)
        k = k * k * (3 - 2 * k)
        real = lambda a: np.concatenate([np.repeat(a[:1], rows, 0), a])
        out = made * (1 - k) + real(metres) * k
        mask = np.where(lat < tile_south, coarse_relief, real(relief))
        return mask, np.maximum(out, 0).astype(np.float32)

    def surface(self):
        """Normal (east, north) and occlusion of the land, with the sea and small lakes filled in."""
        top = np.maximum(self.filled, 0) * EARTH_KM
        p = pad(top, 1, 1, self.wrap)
        gx = (p[:, 2:] - p[:, :-2]) / (2 * self.km_x)
        p = pad(top, 1, 0, False)
        gy = (p[2:] - p[:-2]) / (2 * self.km_y)
        # Brings up gentle slopes more than steep ones, so plains keep some form
        # and mountains don't turn to noise.
        slope = np.hypot(gx, gy)
        gain = self.spec["shading"] * np.clip(0.5 / np.maximum(slope, 1e-6), 0.3, 6) ** 0.3
        gx, gy = gx * gain, gy * gain
        length = np.sqrt(1 + gx**2 + gy**2)
        self.east, self.north = -gx / length, -gy / length
        self.open = self.sky(top)

    def sky(self, top, directions=16):
        """How much sky each point sees, weighted a little to the key light's side."""
        h, w = top.shape
        rows, cols = np.arange(h)[:, None], np.arange(w)[None, :]
        reach = self.km_y * np.array([1, 2, 3.2, 5, 8, 12, 18, 27])
        seen = np.zeros_like(top)
        total = 0
        for i in range(directions):
            a = 2 * np.pi * (i + 0.5) / directions
            slope = np.zeros_like(top)
            for d in reach:
                iy = np.clip(rows + int(round(np.sin(a) * d / self.km_y)), 0, h - 1)
                ix = cols + np.round(np.cos(a) * d / self.km_x).astype(np.int64)
                ix = ix % w if self.wrap else np.clip(ix, 0, w - 1)
                slope = np.maximum(slope, (top[iy, ix] - top) / d)
            weight = 1 + 0.6 * np.cos(a - 0.75 * np.pi)
            seen += weight * (1 - slope / np.sqrt(1 + slope**2))
            total += weight
        return seen / total

    def sample(self, grid, lng, lat):
        west, south, east, north = self.bounds
        h, w = grid.shape
        x = (lng - west) / (east - west) * w - 0.5
        y = (lat - south) / (north - south) * h - 0.5
        return bilinear(grid, x, y, self.wrap)

    def blend(self, world):
        """Match the world's terrain within EDGE_DEG of the edge, where the site
        cross-fades the two, then ease into the region's own over BLEND_DEG."""
        west, south, east, north = self.bounds
        w = self.height.shape[1]
        lng = (west + (np.arange(w) + 0.5) * (east - west) / w)[None, :]
        lat = self.lat[:, None]
        edge = np.minimum(np.minimum(lng - west, east - lng), np.minimum(lat - south, north - lat))
        k = np.clip((edge - EDGE_DEG) / BLEND_DEG, 0, 1).astype(np.float32)
        k = k * k * (3 - 2 * k)
        for name in ("height", "shore", "east", "north", "open"):
            grid = getattr(self, name)
            setattr(self, name, grid * k + world.sample(getattr(world, name), lng, lat) * (1 - k))

    def save_surface(self):
        rgb = np.stack([0.5 + 0.5 * self.east, 0.5 + 0.5 * self.north, self.open], axis=2)
        save(OUT / f"{self.spec['id']}-surface.webp", rgb, self.spec["quality"])


# ---------- Meshes ----------


def icosphere(subdivisions):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1)
    ico = bpy.context.object
    co = np.empty(len(ico.data.vertices) * 3, dtype=np.float32)
    ico.data.vertices.foreach_get("co", co)
    faces = np.empty(len(ico.data.polygons) * 3, dtype=np.int32)
    ico.data.polygons.foreach_get("vertices", faces)
    bpy.data.objects.remove(ico)
    dirs = co.reshape(-1, 3).astype(np.float64)
    dirs /= np.linalg.norm(dirs, axis=1)[:, None]
    lng = np.degrees(np.arctan2(dirs[:, 0], -dirs[:, 1]))
    lat = np.degrees(np.arcsin(np.clip(dirs[:, 2], -1, 1)))
    return dirs, lng, lat, faces.reshape(-1, 3)


def sheet(bounds, step):
    west, south, east, north = bounds
    nx, ny = int((east - west) / step) + 1, int((north - south) / step) + 1
    lng, lat = np.meshgrid(np.linspace(west, east, nx), np.linspace(south, north, ny))
    lng, lat = lng.ravel(), lat.ravel()
    a, b = np.radians(lng), np.radians(lat)
    dirs = np.stack([np.cos(b) * np.sin(a), -np.cos(b) * np.cos(a), np.sin(b)], axis=1)
    i = np.arange(nx * ny).reshape(ny, nx)
    a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    return dirs, lng, lat, np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])


def cache_order(faces, count, size=16):
    """Triangle order that revisits recent vertices (Tipsify), which packs far smaller."""
    corners = faces.ravel()
    around = (np.argsort(corners, kind="stable") // 3).tolist()
    start = np.concatenate([[0], np.cumsum(np.bincount(corners, minlength=count))]).tolist()
    live = np.bincount(corners, minlength=count).tolist()
    tris = faces.tolist()
    stamp, done = [0] * count, [False] * len(tris)
    order, recent = [], []
    time, cursor, fan = size + 1, 0, 0
    while fan >= 0:
        ring = []
        for t in around[start[fan] : start[fan + 1]]:
            if done[t]:
                continue
            done[t] = True
            order.append(t)
            for v in tris[t]:
                ring.append(v)
                recent.append(v)
                live[v] -= 1
                if time - stamp[v] > size:
                    stamp[v] = time
                    time += 1
        fan, best = -1, -1
        for v in ring:
            if live[v] > 0:
                age = time - stamp[v]
                score = age if age + 2 * live[v] <= size else 0
                if score > best:
                    fan, best = v, score
        while fan < 0 and recent:
            v = recent.pop()
            if live[v] > 0:
                fan = v
        while fan < 0 and cursor < count:
            if live[cursor] > 0:
                fan = cursor
            cursor += 1
    return np.array(order)


def build_mesh(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32))
    mesh.update(calc_edges=True)
    return mesh


def pack(mesh):
    """Snap to GRID, drop collapsed triangles and sort everything for compression."""
    co = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", co)
    faces = np.empty(len(mesh.polygons) * 3, dtype=np.int32)
    mesh.polygons.foreach_get("vertices", faces)
    co = np.round(co.reshape(-1, 3).astype(np.float64) * GRID) / GRID
    faces = faces.reshape(-1, 3)
    faces = faces[(np.linalg.norm(co, axis=1)[faces] > 1).any(axis=1)]
    faces = faces[cache_order(faces, len(co))]
    used, first = np.unique(faces.ravel(), return_index=True)
    used = used[np.argsort(first)]
    remap = np.zeros(len(co), dtype=np.int32)
    remap[used] = np.arange(len(used))
    return co[used], remap[faces]


def model(terrain, dirs, lng, lat, faces):
    spec = terrain.spec
    heights = terrain.sample(terrain.height, lng, lat)
    faces = faces[(heights[faces] > 0).any(axis=1)]
    used = np.unique(faces)
    remap = np.zeros(len(dirs), dtype=np.int64)
    remap[used] = np.arange(len(used))
    verts = dirs[used] * (1 + heights[used])[:, None]
    corners = remap[faces]

    mesh = build_mesh(spec["id"], verts, corners)
    obj = bpy.data.objects.new(spec["id"], mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("decimate", "DECIMATE")
    # Hold on to the shoreline, where the outline shows, and thin the inland more.
    near = np.abs(terrain.sample(terrain.shore, lng[used], lat[used])) < spec["shoulder_km"] * 0.4
    keep = obj.vertex_groups.new(name="shoreline")
    keep.add(np.flatnonzero(near).tolist(), 1.0, "REPLACE")
    mod.vertex_group = keep.name
    mod.vertex_group_factor = 4
    mod.invert_vertex_group = True
    mod.ratio = min(1, spec["faces"] / len(corners))
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data = build_mesh(spec["id"], *pack(obj.data))
    obj.vertex_groups.clear()
    print(f"{spec['id']}: {len(corners)} -> {len(obj.data.polygons)} faces, {len(obj.data.vertices)} verts")
    return obj


def export(obj):
    # The exporter keeps 12 bits of position by default, a 3 km grid at this scale.
    from io_scene_gltf2.io.exp import meshopt

    meshopt.EXP_FILTER_BITS = 17
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"{obj.name}.glb"),
        export_format="GLB",
        use_selection=True,
        export_materials="NONE",
        export_normals=False,
        export_texcoords=False,
        export_vertex_color="NONE",
        export_meshopt_compression_enable=True,
        export_meshopt_extension="EXT_meshopt_compression",
    )


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    OUT.mkdir(exist_ok=True)
    manifest = json.loads((SRC / "manifest.json").read_text())
    only = args[args.index("--only") + 1] if "--only" in args else None
    # An extended region keeps its raster's own edge as `tile_south`; the site
    # reads `south`, which is the mesh's.
    for region in manifest["regions"]:
        if region["id"] in EXTEND:
            region.setdefault("tile_south", region["south"])
            region["south"] = EXTEND[region["id"]]["south"]
    (SRC / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    world = Terrain(WORLD)
    if not only:
        world.save_surface()
        export(model(world, *icosphere(10)))
    for region in manifest["regions"]:
        if only and region["id"] != only:
            continue
        terrain = Terrain({**REGION, **region, **EXTEND.get(region["id"], {})}, world)
        terrain.save_surface()
        export(model(terrain, *sheet(terrain.bounds, REGION["step"])))
    if "--blend" in args:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[args.index("--blend") + 1]).resolve()))


main()
