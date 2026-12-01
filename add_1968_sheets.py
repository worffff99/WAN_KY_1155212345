#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Add the five supplied 1968/1969 Lands Department sheets to the archive.

Each ZIP contains a 1-band TIFF and a .tfw world file.  The world-file
coordinates are Hong Kong 1980 Grid metres (EPSG:2326); rasterio reads the
.tfw automatically and assigns the affine transform.  This script:

  1. writes a georeferenced, tiled GeoTIFF master in historical-1968/ (QGIS)
  2. writes a lossless web PNG in imagery/ (Leaflet imageOverlay)
  3. prints the WGS84 bounds for map.js

Run:  python3 add_1968_sheets.py
"""
import os
import zipfile
import rasterio
from PIL import Image
from rasterio.crs import CRS
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import transform

HERE = os.path.dirname(os.path.abspath(__file__))
DOWNLOADS = "/Users/ruthp/Downloads"
MASTER_DIR = os.path.join(HERE, "historical-1968")
WEB_DIR = os.path.join(HERE, "imagery")
MAX_SIDE = 6000

SHEETS = [
    # zip name, short id, web PNG name, display label, add to website?
    ("T1200-190SE_A-196801.zip", "190SE_A", "layer-13-190SE_A.png", "190se_a_1968", True),
    ("T1200-190SE_B-196801.zip", "190SE_B", "layer-14-190SE_B.png", "190se_b_1968", True),
    ("T1200-190SE_D-196801.zip", "190SE_D", "layer-15-190SE_D.png", "190se_d_1968", False),
    ("T1200-191SW_A-196802.zip", "191SW_A", "layer-16-191SW_A.png", "191sw_a_1968", True),
    ("T1200-191SW_C-196802.zip", "191SW_C", "layer-17-191SW_C.png", "191sw_c_1968", True),
]


def process(zip_name, short, png_name, label, add_to_web):
    zip_path = os.path.join(DOWNLOADS, zip_name)
    base = zip_name[:-4]
    master_path = os.path.join(MASTER_DIR, base + "_2326.tif")
    web_path = os.path.join(WEB_DIR, png_name)

    with zipfile.ZipFile(zip_path) as zf:
        with zf.open(base + ".tif") as raw:
            # rasterio needs a seekable source; the archive is small enough
            # to hold the uncompressed TIFF in memory.
            import io
            mem = io.BytesIO(raw.read())
        # The .tfw is a separate file, so rasterio cannot see it inside the
        # in-memory TIFF.  Read it explicitly.  World-file E/N refer to the
        # centre of the upper-left pixel; GDAL wants the upper-left corner.
        tfw_lines = zf.read(base + ".tfw").decode("ascii").split()
        a, b, c, d, e, f = (float(v) for v in tfw_lines)
        x_ul = e - a / 2
        y_ul = f - d / 2
        source_transform = from_origin(x_ul, y_ul, a, abs(d))
        with rasterio.open(mem) as src:
            width, height = src.width, src.height
            profile = {
                "driver": "GTiff",
                "width": width,
                "height": height,
                "count": 1,
                "dtype": "uint8",
                "crs": CRS.from_epsg(2326),
                "transform": source_transform,
                "compress": "lzw",
                "tiled": True,
                "blockxsize": 256,
                "blockysize": 256,
                "BIGTIFF": "IF_SAFER",
            }
            with rasterio.open(master_path, "w", **profile) as dst:
                dst.write(src.read(1), 1)
                dst.build_overviews([2, 4, 8, 16], Resampling.average)
                dst.update_tags(ns="rio_overview", resampling="average")

            west, north = source_transform * (0, 0)
            east, south = source_transform * (width, height)
            xs, ys = transform(CRS.from_epsg(2326), CRS.from_epsg(4326),
                               [west, east], [south, north])
            bounds = (xs[0], ys[0], xs[1], ys[1])  # W, S, E, N

            if add_to_web:
                scale = min(1.0, MAX_SIDE / max(width, height))
                out_w = max(1, int(round(width * scale)))
                out_h = max(1, int(round(height * scale)))
                arr = src.read(1, out_shape=(out_h, out_w), resampling=Resampling.bilinear)
                Image.fromarray(arr, "L").save(web_path, "PNG", optimize=True)

    print(f'{short:<8} {png_name:<24} '
          f'[[{bounds[1]:.7f}, {bounds[0]:.7f}], [{bounds[3]:.7f}, {bounds[2]:.7f}]],'
          f'  // {label}'
          f'{"  (duplicate of layer-1; not added)" if not add_to_web else ""}')


def main():
    os.makedirs(MASTER_DIR, exist_ok=True)
    os.makedirs(WEB_DIR, exist_ok=True)
    print("const NEW_1968_BOUNDS = {")
    for args in SHEETS:
        process(*args)
    print("};")


if __name__ == "__main__":
    main()
