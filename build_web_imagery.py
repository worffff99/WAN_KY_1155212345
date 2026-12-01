#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Export the georeferenced historical sheets as plain PNG images for Leaflet.

The TIFFs are still kept in the repository for QGIS, but a browser opened from
file:// cannot fetch them (the browser blocks fetch of local files).  A normal
<img> is allowed, so Leaflet's imageOverlay is used instead.  The PNGs are
lossless 8-bit greyscale copies of the first band of each rebuilt GeoTIFF; the
bounds are read from the GeoTIFF and printed as a JavaScript constant for map.js.

Run:  python3 build_web_imagery.py
"""
import os
import rasterio
import numpy as np
from PIL import Image
from rasterio.warp import transform_bounds

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "imagery")

FILES = [
    "layer-1-t1200_190se_d_196801_modified_22cd3a28_97da_4b43.tif",
    "layer-2-t1200_207ne_b_196802_modified_03bddc70_106b_45e1.tif",
    "layer-3-t1200_190se_d_197812_modified_4ceb8c13_093f_4108.tif",
    "layer-4-t1200_207ne_b_197807_modified_32265cf2_66bb_40a3.tif",
    "layer-5-hp1c_09se13a_198704_modified_6b95ddb4_348f_49ba_.tif",
    "layer-6-hp1c_09se13a_199805_modified_c9110147_e67c_439f_.tif",
    "layer-7-hp1c_09se13a_200803_modified_e43825a2_0ba4_43d2_.tif",
    "layer-8-hp1c_09se13c_198709_modified_8e0f284f_90e1_44c1_.tif",
    "layer-9-hp1c_09se13c_199910_modified_8bce7e8d_9809_4fbd_.tif",
    "layer-10-hp1c_09se13c_200801_modified_367a29c2_5cde_49c2_.tif",
    "layer-11-9se_a_2026.tif",
    "layer-12-9se_c_2026.tif",
]


def export(path):
    src = os.path.join(HERE, path)
    number = int(path.split("-")[1])
    out_name = f"layer-{number}.png"
    out_path = os.path.join(OUT_DIR, out_name)
    with rasterio.open(src) as ds:
        grey = ds.read(1)
        west, south, east, north = transform_bounds(ds.crs, "EPSG:4326", *ds.bounds)

    # Some scans have a solid black strip outside the map frame.  Trim only a
    # contiguous near-black margin at each edge, then shrink the bounds by the
    # same fraction so the map content stays exactly where it was.
    black = grey < 20
    col = black.mean(axis=0)
    row = black.mean(axis=1)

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
    if left or right or top or bottom:
        height, width = grey.shape
        grey = grey[top:height - bottom, left:width - right]
        span_x, span_y = east - west, north - south
        west, east = west + span_x * left / width, east - span_x * right / width
        south, north = south + span_y * bottom / height, north - span_y * top / height

    Image.fromarray(grey, "L").save(out_path, format="PNG", optimize=True)
    return out_name, os.path.getsize(out_path), ((south, west), (north, east))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print("const IMAGE_BOUNDS = {")
    for path in FILES:
        name, size, (sw, ne) = export(path)
        key = "layer-" + name.split("-")[1]
        print(f'  "{key}": [[{sw[0]:.7f}, {sw[1]:.7f}], [{ne[0]:.7f}, {ne[1]:.7f}]],'
              f'  // {size / 1e6:.1f} MB')
    print("};")


if __name__ == "__main__":
    main()
