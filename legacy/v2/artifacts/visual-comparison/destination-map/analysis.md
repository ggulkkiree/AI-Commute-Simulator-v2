# DestinationMap visual comparison

## Reference structure

- A bright outdoor bus-stop scene remains visible along the left edge.
- A large framed, top-down neighborhood map dominates the center and right.
- The current bus-stop marker is placed at the upper-left edge of the map.
- School and community center are in the upper map region; market and company are in the lower region.
- The student and guide mascot remain on the left sidewalk.
- A cream guidance panel sits at the top and a blue navigation control runs along the bottom.

## Iteration record

1. Baseline capture: the implementation was a horizontally clipped card picker with a separate guide column and no meaningful map geography.
2. Round 1: introduced a clean bus-stop/map scene and rebuilt current position, four destination choices, student, mascot, guidance, and navigation as independent elements.
3. Round 2: checked marker spacing and live labels against the reference placement, keeping roads, crossings, and park areas unobstructed.
4. Round 3: compacted the header for stable 16:9 rendering, verified all markers at 1920×1080, and selected the target company marker through to the arrival cutscene.

## Self-assessment

- Overall composition: 24/25
- Major element position and size: 19/20
- Spacing and alignment: 14/15
- Background and image placement: 14/15
- Color and contrast: 9/10
- Typography: 5/5
- Buttons, cards, and badges: 5/5
- Overall visual impression: 4/5
- Total: 94/100

## Remaining differences

- The destination markers use accessible emoji-based building symbols rather than the detailed painted building portraits in the reference.
- The selected profile character differs from the fixed walking child in the reference.
- The clean scene reconstruction changes small street and house details.
- At 1920×1080, all four destination markers and the navigation control remain inside the viewport and the document has no overflow. The stored in-app browser PNG is a downsampled capture of the same layout.
