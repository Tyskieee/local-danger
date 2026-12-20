# Real-phone driving navigation test checklist

Use a real phone on a real road. Start a route, then press "Start driving".

- Step timing: the first step is spoken within a few seconds of starting. Each next step is spoken as you approach it, not all at once.
- Wake lock: the screen stays on while driving. It turns off after you press "Stop driving".
- Re-routing: drive off the route. The app says it is finding a new route, then speaks the new steps.
- Arrival: when you reach the destination, the app says you arrived and stops driving mode.
- Hazards: a hazard on the route is spoken once when you get close. It is not repeated.
- Low signal: turn on low-signal mode while driving. The map, route, and alerts stay on screen.

After each test, check the browser console for errors.

## Results (fill in after a real-phone test)

- Step timing: pass / fail / notes:
- Wake lock: pass / fail / notes:
- Re-routing: pass / fail / notes:
- Arrival: pass / fail / notes:
- Hazards: pass / fail / notes:
- Low signal: pass / fail / notes:
- Console errors: none / list:
# Map layout states manual check

Check on a narrow (375px) and a wide (1200px) viewport. Use the browser dev tools to resize.

## Collapsed bottom panel (default)
- Filter chips sit at the top on both mobile and desktop. Height is about 23px, not stretched.
- Floating card toggle is visible (top-left). It does not sit off-screen.
- First-aid is visible on the map tab. On mobile it sits below the location button. On desktop it sits top-right.
- No element overlaps another (verified on 375px and 1200px viewports).

## Expanded bottom panel (open "Route & details")
- Filter chips stay at the top. They are not stretched.
- First-aid does not overlap the filter chips.
- The map still fills the tab. The floating card and chips stay usable.
- --panel-h is set from the measured panel height.

## Collapsed floating card
- The toggle stays visible (top-left) on both viewports. It does not sit off-screen.
- The filter bar shifts left to fill the space.
- Clicking it expands the card again.

## First-aid reachability
- On the Map tab, first-aid is visible and tappable.
- On the SOS tab, first-aid is in the page flow and scrollable.
- Expanding first-aid shows all tips (scroll if needed). It does not overlap the filter chips.

## After each check
- Open the browser console. There should be no errors.

# Real-phone map layout and navigation checklist

Run on a real phone in portrait. Open the Map tab.

## Filter chips, panel collapsed
- Chips sit at the top. They do not stretch to full height.
- Chips do not overlap the float toggle or the location button.
- You can scroll the chips left and right.

## Filter chips, panel expanded (open "Route & details")
- Chips stay at the top. They do not stretch.
- Chips do not overlap the filter area below.
- The map still fills the screen.

## First-aid tap targets
- First-aid is visible and tappable on the Map tab.
- Tapping it expands and collapses. All tips show.
- It does not cover the filter chips or the location button.
- On the SOS tab, first-aid is in the page flow and scrollable.

## GPS navigation progress
- Start a route, then start driving or walking.
- The progress readout shows remaining distance and time.
- The marker moves and the map follows it.
- When you go off route, the readout says "off route".
- When you reach the destination, navigation stops and "You have arrived." shows.
- Stopping navigation hides the progress readout.

## Arrival under 30 m
- Drive or walk to within 30 m of the destination.
- Navigation stops on its own.
- "You have arrived." toast shows.
- The progress readout hides.
- The wake lock is released (screen can turn off).

## Dead reckoning and estimated marker
- Start navigation, then block GPS (turn off location or go indoors).
- After 6 s with no fix, the marker turns amber and "(estimated)" appears in the progress readout.
- After 30 s with no fix, estimating stops and "GPS signal lost. Position no longer updated." shows.
- When a real fix arrives, the marker returns to blue and "(estimated)" disappears.
- Stopping navigation clears the estimated state.

## After each check
- Open the browser console. There should be no errors.
