# BusRide visual comparison

## Reference structure

- A bright bus interior fills the scene, viewed down the aisle toward the windshield.
- A wide cream instruction panel sits at the top without obscuring the windows.
- The student occupies the left foreground seat area and the guide mascot sits at lower left.
- The stop-request control is attached to the right side of the scene.
- A compact horizontal stop timeline occupies the lower-right area.
- A slim blue continue control runs along the bottom.

## Iteration record

1. Baseline capture: the full reference screenshot was used as a background and a second card-based stop panel covered the baked-in route panel.
2. Round 1: introduced a clean bus-interior scene; rebuilt the student, mascot, instruction panel, bell control, stop timeline, and continue control as independent UI elements.
3. Round 2: increased and cropped the selected-student sprite into the foreground seat area and made the route panel opaque enough to remain legible over the seats.
4. Round 3: advanced through the route to `본앤하이리 앞`, verified passed/current/target states, and confirmed target-stop guidance and bell emphasis.

## Self-assessment

- Overall composition: 23/25
- Major element position and size: 18/20
- Spacing and alignment: 14/15
- Background and image placement: 14/15
- Color and contrast: 9/10
- Typography: 5/5
- Buttons, cards, and badges: 5/5
- Overall visual impression: 4/5
- Total: 92/100

## Remaining differences

- The selected profile character uses a standing source sprite cropped into the seat area rather than the fixed side-facing seated child in the reference.
- The clean interior reconstruction changes small seat, street, and rail details.
- The route timeline uses the scenario's Korean stop data rather than the English placeholder labels drawn in the reference.
- At the 1920×1080 layout viewport, all controls remain within bounds and document scroll size equals the viewport. The in-app browser raster export is downsampled and clips part of the far-right capture surface, so the stored PNG is not a lossless 1920-pixel-wide export.
