# BusStop visual comparison

## Reference structure

- 16:9 bus-stop scene with the shelter and guide character on the left, the student at left-center, and the arriving bus centered on the right.
- A wide cream instruction panel occupies the upper center.
- The target bus number appears in a small guide bubble at lower left.
- Ride and wait controls sit over the lower-right road area, with a slim progress-style control along the bottom.
- The live bus number belongs on the bus destination display and front plate.

## Iteration record

1. Baseline capture: the existing implementation placed the complete reference screenshot behind controls. Dynamic labels covered baked-in labels and the selected student could not be represented independently.
2. Round 1: replaced the screenshot with `bus-stop-clean-v1.png`, a scene-only illustration; restored the selected-student sprite, clean mascot, live route displays, instruction panel, and real HTML controls.
3. Round 2: enlarged and repositioned the dynamic student to match the reference silhouette and vertical scale.
4. Round 3: exercised the wait flow from 999 to 119 to 200 and strengthened the target state on both physical bus-number displays and the ride control.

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

- The dynamic student uses the selected profile sprite, so pose and clothing differ from the fixed child in the reference.
- The clean scene reconstruction changes small foliage, road, and bus-detail textures.
- The instruction panel contains the required live guidance rather than remaining blank.
- The browser layout viewport was verified at 1920×1080. The in-app browser raster export is downsampled by its capture surface, so the stored PNG is a smaller 16:9 representation of that layout.
