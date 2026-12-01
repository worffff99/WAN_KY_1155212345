#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Re-encode the historical map-sheet GeoTIFFs so they decode quickly in the browser.

Problem: the original sheets are 13k-16k px, 4-band (RGBA) GeoTIFFs compressed
with DEFLATE and no tiling or overviews.  geotiff.js (inside georaster) must
decompress the whole image in JavaScript, which takes 20-45 s per sheet and
makes the timeline look like it never loads.  They are also, in fact, monochrome
topographic/cadastral line maps stored as R=G=B with a useless 255-alpha band.

Fix (georeferencing lossless, pixels lossless):
  * keep only the single grey channel, duplicated to R/G/B -> 3-band
  * downscale to a max side of 6000 px (still far more than a web map needs)
  * LZW-compress (lossless; JPEG would ring thin lines and colour-shift grey)
  * 256 px tiles + internal overviews, so QGIS/Desktop reads them quickly
  * keep EPSG:3857 and the exact same bounds/transform

The browser no longer decodes these TIFFs: build_web_imagery.py exports lossless
PNG copies with the same bounds, and map.js displays those with imageOverlay.
The .tif files remain the georeferenced masters for QGIS.

Run:  python3 rebuild_imagery.py
"""
import os
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin

HERE = os.path.dirname(os.path.abspath(__file__))
MAX_SIDE = 6000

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


def rebuild(path):
    src = os.path.join(HERE, path)
    with rasterio.open(src) as ds:
        w, h = ds.width, ds.height
        scale = min(1.0, MAX_SIDE / max(w, h))
        out_w = max(1, int(round(w * scale)))
        out_h = max(1, int(round(h * scale)))
        out_transform = from_origin(
            ds.bounds.left, ds.bounds.top,
            ds.res[0] / scale, abs(ds.res[1]) / scale,
        )
        # georaster-layer-for-leaflet renders single-band rasters poorly (grey is
        # interpreted as a ramp/alpha and comes out black), so write the one grey
        # channel into R, G and B.  Three identical LZW bands still decode fast.
        profile = {
            "driver": "GTiff",
            "width": out_w,
            "height": out_h,
            "count": 3,
            "dtype": "uint8",
            "crs": ds.crs,
            "transform": out_transform,
            "compress": "lzw",      # lossless; JPEG would ring the line work
            "photometric": "rgb",
            "tiled": True,
            "blockxsize": 256,
            "blockysize": 256,
            "BIGTIFF": "IF_SAFER",
        }

        tmp = src + ".tmp.tif"
        with rasterio.open(tmp, "w", **profile) as dst:
            arr = ds.read(1, out_shape=(out_h, out_w), resampling=Resampling.bilinear)
            for bi in (1, 2, 3):
                dst.write(arr, bi)
            dst.build_overviews([2, 4, 8, 16], Resampling.average)
            dst.update_tags(ns="rio_overview", resampling="average")

    os.replace(tmp, src)
    return out_w, out_h


def main():
    for path in FILES:
        src = os.path.join(HERE, path)
        if not os.path.exists(src):
            print("SKIP (missing)", path)
            continue
        before = os.path.getsize(src)
        w, h = rebuild(path)
        after = os.path.getsize(src)
        print("%-72s -> %dx%d  %6.1fMB -> %5.1fMB" %
              (path, w, h, before / 1e6, after / 1e6))


if __name__ == "__main__":
    main()
