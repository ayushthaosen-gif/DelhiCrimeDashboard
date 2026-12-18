# Building footprint and height by ward (Google Open Buildings 2.5D Temporal, 2023)

`ward_buildings_2023.json`: one row per legacy ward (290). Made by `scripts/derive_ward_buildings.py` from 27 GeoTIFF tiles (17.3 GB in total; address, size and SHA-256 of each are listed in the file). The tiles were deleted after reading and are not in the repository.

- Source: Google Research, Open Buildings 2.5D Temporal Dataset, inference of 2023-06-30 (CC BY 4.0). Cite it when you reuse these figures.
- Method: each 0.5 m pixel counts as a building where `building_presence` is 0.5 or more. Pixels are summed into 10 m cells. Where tiles overlap, a cell is taken from the first tile that has data.
- `builtShare`: building footprint divided by ward area. `meanBuildingHeightM`: average height of building pixels, weighted by footprint, in metres above the ground. `volumeMillionM3`: footprint times height.
- Limits: heights are estimated from satellite images, not surveyed. Small, low or shaded buildings can be missed. Cover can read high or low in dense lanes. The wards are the legacy 290, from before the 2022 delimitation.
