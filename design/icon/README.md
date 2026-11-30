# Trellis icon

`trellis-icon.svg` is the source for every exported size. It's a diamond lattice of dots with the top diamond lit in the site accent (`#7ee0a1`) on the page background (`#0a0f0d`), so it reads as growth on a structure.

## Files

- `trellis-icon.svg` is the master, on a rounded tile. `public/favicon.svg` is a copy of it.
- `trellis-mark.svg` is the mark with no background, for dark backgrounds.
- `trellis-icon-512.png` is for profile pictures, social cards and slides.
- `apple-touch-icon.png` (180px) has square corners, since iOS rounds them itself.
- `favicon-32.png` is the fallback for browsers without SVG favicons.

## Options

`options/` holds the other directions we considered, kept for later. `lattice-variations.png` compares the lattice variants side by side (row 1 is the current icon).

- `lattice-climbing-vine.svg` lights a path zigzagging from the bottom to the top.
- `lattice-lines-only.svg` drops the dim dots, so only the lit diamond has nodes.
- `lattice-rising-brightness.svg` brightens each row from bottom to top.
- `lattice-single-tip.svg` fills more of the tile and lights only the top point.
- `t-monogram.svg`, `stacked-chevrons.svg` and `dot-grid-path.svg` are the non-lattice directions.

## Updating the exports

Edit `trellis-icon.svg`, copy it to `public/favicon.svg`, and re-render the PNGs at the sizes above (eg with a headless browser drawing the SVG to a canvas).
