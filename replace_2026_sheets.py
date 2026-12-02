#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Replace the two old 2026 layers with the four iB5000 9-SE sheets (A/B/C/D).

Each ZIP contains a 3-band RGB GeoTIFF in Hong Kong 1980 Grid (EPSG:2326)
and a .tfw world file.  This script writes tiled RGB GeoTIFF masters for QGIS
and lossless RGB PNG overlays for the website.  Unlike the older survey scans
these sheets have no black scan margins, so no cropping is needed.

Run:  python3 replace_2026_sheets.py
"""
import io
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
MASTER_DIR = os.path.join(HERE, "historical-2026")
WEB_DIR = os.path.join(HERE, "imagery")
MAX_SIDE = 6000

SHEETS = [
    ("iB5000_9-SE-A_TIFF.zip", "9-SE-A", "layer-29-9SE-A-2026.png", "9SE_A_2026"),
    ("iB5000_9-SE-B_TIFF.zip", "9-SE-B", "layer-30-9SE-B-2026.png", "9SE_B_2026"),
    ("iB5000_9-SE-C_TIFF.zip", "9-SE-C", "layer-31-9SE-C-2026.png", "9SE_C_2026"),
    ("iB5000_9-SE-D_TIFF.zip", "9-SE-D", "layer-32-9SE-D-2026.png", "9SE_D_2026"),
]


def process(zip_name, short, png_name, label):
    zip_path = os.path.join(DOWNLOADS, zip_name)
    member = short + "/" + short
    master_path = os.path.join(MASTER_DIR, short + "_2326.tif")
    web_path = os.path.join(WEB_DIR, png_name)

    with zipfile.ZipFile(zip_path) as zf:
        with zf.open(member + ".tif") as raw:
            mem = io.BytesIO(raw.read())
        # World-file E/N are the centre of the upper-left pixel.
        a, b, c, d, e, f = (float(v) for v in zf.read(member + ".tfw").decode("ascii").split())
        source_transform = from_origin(e - a / 2, f - d / 2, a, abs(d))

        with rasterio.open(mem) as src:
            width, height = src.width, src.height
            rgb = src.read([1, 2, 3])
            profile = {
                "driver": "GTiff",
                "width": width,
                "height": height,
                "count": 3,
                "dtype": "uint8",
                "crs": CRS.from_epsg(2326),
                "transform": source_transform,
                "compress": "lzw",
                "tiled": True,
                "blockxsize": 256,
                "blockysize": 256,
                "photometric": "RGB",
                "BIGTIFF": "IF_SAFER",
            }
            with rasterio.open(master_path, "w", **profile) as dst:
                dst.write(rgb)
                dst.build_overviews([2, 4, 8, 16], Resampling.average)
                dst.update_tags(ns="rio_overview", resampling="average")

            west, north = source_transform * (0, 0)
            east, south = source_transform * (width, height)
            xs, ys = transform(CRS.from_epsg(2326), CRS.from_epsg(4326),
                               [west, east], [south, north])
            west, south, east, north = xs[0], ys[0], xs[1], ys[1]

            scale = min(1.0, MAX_SIDE / max(width, height))
            out_w, out_h = max(1, int(round(width * scale))), max(1, int(round(height * scale)))
            rgb = src.read([1, 2, 3], out_shape=(3, out_h, out_w),
                           resampling=Resampling.bilinear)

    Image.fromarray(rgb.transpose(1, 2, 0), "RGB").save(web_path, "PNG", optimize=True)
    size_mb = os.path.getsize(web_path) / 1e6
    print(f'{short:<8} {png_name:<26} '
          f'[[{south:.7f}, {west:.7f}], [{north:.7f}, {east:.7f}]],  // {label}  {size_mb:.1f} MB')


def main():
    os.makedirs(MASTER_DIR, exist_ok=True)
    os.makedirs(WEB_DIR, exist_ok=True)
    print("const NEW_2026_BOUNDS = {")
    for args in SHEETS:
        process(*args)
    print("};")


if __name__ == "__main__":
    main()
