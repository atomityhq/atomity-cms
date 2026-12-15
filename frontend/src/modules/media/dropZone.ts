/**
 * Tracks which elements inside a drop zone a drag is over, so the zone knows when the drag has left it.
 *
 * `dragenter` and `dragleave` bubble, and when the pointer moves from one element to another the browser
 * fires `dragenter` on the new element before `dragleave` on the old one. So the list never empties while
 * the pointer stays inside the zone, and it empties when the drag leaves the zone, leaves the window or is
 * cancelled with Esc. It does not read `relatedTarget`, which older Safari versions leave null on drag
 * events.
 */

/** Records that the drag entered `target`. */
export function enterDragTarget(targets: readonly EventTarget[], target: EventTarget): EventTarget[] {
  return [...targets, target];
}

/**
 * Records that the drag left `target`. Also drops elements that are no longer inside `zone`, such as one
 * removed by a re-render, which never gets its own `dragleave`. An element entered twice is removed once,
 * because browsers can repeat these events on the same element.
 */
export function leaveDragTarget(zone: Node, targets: readonly EventTarget[], target: EventTarget): EventTarget[] {
  const remaining = targets.filter((t) => t instanceof Node && zone.contains(t));
  const index = remaining.indexOf(target);
  if (index !== -1) remaining.splice(index, 1);
  return remaining;
}
