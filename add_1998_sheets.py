#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Add the supplied 1998-1999 sheets to the archive.

Each ZIP contains a 1-band TIFF plus a .tfw world file.  The coordinates are
Hong Kong 1980 Grid metres (EPSG:2326).  This script writes tiled GeoTIFF
masters for QGIS and lossless PNG overlays for the website, trimming any
solid black scan margins and adjusting the bounds to match.

Run:  python3 add_1998_sheets.py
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
MASTER_DIR = os.path.join(HERE, "historical-1998")
WEB_DIR = os.path.join(HERE, "imagery")
MAX_SIDE = 6000

SHEETS = [
    ("HP1C-09SE07B-199905.zip", "09SE07B", "layer-21-09SE07B-1998.png", "09se07b_1998"),
    ("HP1C-09SE13B-199805.zip", "09SE13B", "layer-22-09SE13B-1998.png", "09se13b_1998"),
    ("HP1C-09SE08D-199806.zip", "09SE08D", "layer-23-09SE08D-1998.png", "09se08d_1998"),
    ("HP1C-09SE08B-199806.zip", "09SE08B", "layer-24-09SE08B-1998.png", "09se08b_1998"),
]


def trim(arr):
    black = arr < 20
    col, row = black.mean(axis=0), black.mean(axis=1)

    def run(values):
        count = 0
        for value in values:
            if value > 0.25:
                count += 1
            else:
                break
        return count

    left, right = run(col), run(col[::-1])
    top, bottom = run(row), run(row[::-1])
    return arr[top:arr.shape[0] - bottom, left:arr.shape[1] - right], left, right, top, bottom


def process(zip_name, short, png_name, label):
    zip_path = os.path.join(DOWNLOADS, zip_name)
    base = zip_name[:-4]
    master_path = os.path.join(MASTER_DIR, base + "_2326.tif")
    web_path = os.path.join(WEB_DIR, png_name)

    with zipfile.ZipFile(zip_path) as zf:
        with zf.open(base + ".tif") as raw:
            mem = io.BytesIO(raw.read())
        # World-file E/N are the centre of the upper-left pixel.
        a, b, c, d, e, f = (float(v) for v in zf.read(base + ".tfw").decode("ascii").split())
        source_transform = from_origin(e - a / 2, f - d / 2, a, abs(d))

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
            west, south, east, north = xs[0], ys[0], xs[1], ys[1]

            scale = min(1.0, MAX_SIDE / max(width, height))
            out_w, out_h = max(1, int(round(width * scale))), max(1, int(round(height * scale)))
            arr = src.read(1, out_shape=(out_h, out_w), resampling=Resampling.bilinear)

    arr, left, right, top, bottom = trim(arr)
    h, w = arr.shape
    span_x, span_y = east - west, north - south
    west, east = west + span_x * left / w, east - span_x * right / w
    south, north = south + span_y * bottom / h, north - span_y * top / h
    Image.fromarray(arr, "L").save(web_path, "PNG", optimize=True)

    print(f'{short:<8} {png_name:<26} '
          f'[[{south:.7f}, {west:.7f}], [{north:.7f}, {east:.7f}]],  // {label}')


def main():
    os.makedirs(MASTER_DIR, exist_ok=True)
    os.makedirs(WEB_DIR, exist_ok=True)
    print("const NEW_1998_BOUNDS = {")
    for args in SHEETS:
        process(*args)
    print("};")


if __name__ == "__main__":
    main()
