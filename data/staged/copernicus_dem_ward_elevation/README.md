# Ward elevation from the Copernicus 30 m elevation model

`ward_elevation_2026.json` gives, for each of the 290 legacy wards, the lowest, average and highest ground height and the difference between them (relief), in metres. It was worked out by `scripts/derive_ward_elevation.py` from the two Copernicus DEM GLO-30 tiles that cover Delhi (N28 E076 and N28 E077), with each tile's URL, size and SHA-256 recorded in the file. The tiles (about 41 MB each) are not in the repository.

## What it is, and is not
- Height in metres above the EGM2008 geoid, at 30 m. It is a surface model, so rooftops and tree canopy are included. It is not a survey of the ground.
- Delhi is almost flat: wards run from about 193 m to 316 m. Relief of a few metres inside a ward is within the model's error, so use it for the Ridge and the Yamuna floodplain, not for drainage design.
- Wards are the legacy 290, not the current 250.
- Licence: free to use with the Copernicus attribution ("Contains modified Copernicus data"). Check the current licence before redistributing the tiles.

## Not yet done
Not wired into the ward profiles or the 3D map. Building heights (Open Buildings 2.5D Temporal, about 40 tiles of 50 MB for one year, and GHSL GHS-BUILT-H) are not downloaded.
