# Compared to

How GestureOS (0.8.3) sits next to raw Pointer Events, Hammer.js, @use-gesture and interact.js. The facts about the other
projects were read on their own pages (see [Sources](#sources)); if one is wrong or out of date, please open an issue.

GestureOS is the young one here: it is before 1.0 and was first published to npm in December 2026.

| | GestureOS | Hammer.js | @use-gesture | interact.js |
| --- | --- | --- | --- | --- |
| Drag | yes | yes (pan) | yes | yes |
| Long press | yes | yes (press) | | yes (hold) |
| Two-finger pinch / rotate | camera or plane only (`gesture-os/view`) | yes, off by default | pinch | yes (gesture) |
| Swipe | no pointer swipe event | yes | yes | |
| Resize, drop zones, snapping | panels and grid modules | | | yes |
| Framework | none; Vue composables for some modules | none | React and vanilla | none |
| Licence | MIT | MIT | MIT | MIT |
| Latest stable npm release | 0.8.3, Dec 2026 | 2.0.10, Nov 2026 | 10.3.1, Mar 2024 | 1.10.29, Nov 2026 |

An empty cell means we did not check, not that the feature is missing.

## Raw Pointer Events

Pointer Events are built into the browser: nothing to install, nothing between you and the input, and full control over
capture and `touch-action`. For one draggable element or one click, that is enough.

They report what the pointer does (down, move, up, cancel). The meaning is yours to write: the long-press timer, the
"did it move too far?" tolerance, a larger one for fingers, and deciding which of two features gets a drag. GestureOS is
that layer, as a press state machine plus a priority list.

**Pick raw Pointer Events if** one element has one behaviour. **Pick GestureOS if** several features react to the same press.

## Hammer.js

Hammer has what GestureOS lacks: pinch, rotate and swipe recognisers on any element, and a history on npm that
goes back to 2013. After 2.0.8 (April 2016), releases resumed in November 2026, and 2.1.0 is in release candidate.

It is built around recognisers you add to a manager and relate with `recognizeWith` and `requireFailure`. GestureOS has a
fixed set of press gestures, including "long press, then drag" as its own event (`holdDrag`), and settles conflicts
between *handlers*: they are asked by priority and the first to return `true` owns the gesture.

**Pick Hammer if** you need multi-finger recognisers on elements. **Pick GestureOS if** you need several features to share
one press.

## @use-gesture

@use-gesture has React hooks, a vanilla package, and gestures GestureOS does not offer as events: pinch, wheel, scroll,
hover, move and swipe. Its drag has useful options built in: bounds, rubberband, axis lock, keyboard displacement. It is
made to be paired with an animation library such as react-spring.

GestureOS has no React hooks (you wire it in a `useEffect`). Its drag options are fewer; what it adds is the tap / hold /
drag / hold-drag split, one owner per gesture, bindings written as data and `describe()` for a shortcut list. Its drag
has a `delay` option, which postpones the handler; a long press followed by a drag is not a separate gesture there.

**Pick @use-gesture if** you build in React and want rich drag, pinch and scroll data. **Pick GestureOS if** you want the
same press rules and priorities outside a component tree, on a canvas or a 3D scene.

## interact.js

interact.js does much more with the dragged thing: resizing from edges, drop zones, snapping, restrictions, inertia,
two-finger gestures with angle and scale, several interactions at once. It also has `tap`, `doubletap` and `hold` events,
and a `hold` option that starts a drag or resize only after a delay.

GestureOS does not resize or drop elements from its core (its `panels` and `grid` modules (and `drag`, in the 0.9 release candidate) cover narrower
cases). Its job is earlier: deciding what a press means and who gets it, for mouse, touch, pen or a
[virtual pointer](virtual-pointer.md) driven by a gamepad or a hand.

**Pick interact.js if** you need to drag, resize and drop elements. **Pick GestureOS if** the hard part is telling
gestures apart.

## Not in GestureOS today

No pinch, rotate or swipe events on arbitrary elements, and one press at a time per instance.

## Sources

All checked 2026-12-22.

- Pointer Events: <https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events>
- Hammer.js: <https://raw.githubusercontent.com/hammerjs/hammer.js/master/README.md>,
  <https://raw.githubusercontent.com/hammerjs/hammer.js/master/CHANGELOG.md>,
  <https://hammerjs.github.io/getting-started/>, <https://registry.npmjs.org/hammerjs>
- @use-gesture: <https://raw.githubusercontent.com/pmndrs/use-gesture/main/README.md>,
  <https://use-gesture.netlify.app/docs/gestures>, <https://use-gesture.netlify.app/docs/options>,
  <https://registry.npmjs.org/@use-gesture/react>
- interact.js: <https://raw.githubusercontent.com/taye/interact.js/main/README.md>, <https://interactjs.io/docs>,
  <https://interactjs.io/docs/events>, <https://interactjs.io/docs/action-options>,
  <https://registry.npmjs.org/interactjs>
