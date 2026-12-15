// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { enterDragTarget, leaveDragTarget } from "./dropZone";

function setup() {
  const zone = document.createElement("div");
  const first = document.createElement("button");
  const image = document.createElement("img");
  first.append(image);
  const second = document.createElement("button");
  zone.append(first, second);
  const outside = document.createElement("nav");
  document.body.append(zone, outside);
  return { zone, first, image, second, outside };
}

describe("drop zone drag targets", () => {
  it("adds the entered element without changing the previous list", () => {
    const { first } = setup();
    const before: EventTarget[] = [];
    const after = enterDragTarget(before, first);
    expect(after).toEqual([first]);
    expect(before).toEqual([]);
  });

  it("stays non-empty while the pointer crosses two children, and empties when it leaves", () => {
    const { zone, first, second } = setup();
    // Browser order: dragenter on the new element, then dragleave on the old one.
    let targets = enterDragTarget([], zone); // enters the zone's padding
    targets = enterDragTarget(targets, first);
    targets = leaveDragTarget(zone, targets, zone);
    expect(targets).toEqual([first]);
    targets = enterDragTarget(targets, second);
    targets = leaveDragTarget(zone, targets, first);
    expect(targets).toEqual([second]);
    targets = leaveDragTarget(zone, targets, second); // leaves the window, or Esc
    expect(targets).toEqual([]);
  });

  it("stays non-empty when the pointer moves onto a child of a child", () => {
    const { zone, first, image } = setup();
    let targets = enterDragTarget([], first);
    targets = enterDragTarget(targets, image);
    targets = leaveDragTarget(zone, targets, first);
    expect(targets).toEqual([image]);
  });

  it("removes an element that was entered twice only once", () => {
    const { zone, first } = setup();
    let targets = enterDragTarget(enterDragTarget([], first), first);
    targets = leaveDragTarget(zone, targets, first);
    expect(targets).toEqual([first]);
  });

  it("drops elements that were removed from the zone and never got a dragleave", () => {
    const { zone, first, second } = setup();
    let targets = enterDragTarget(enterDragTarget([], first), second);
    first.remove();
    targets = leaveDragTarget(zone, targets, second);
    expect(targets).toEqual([]);
  });

  it("ignores a dragleave on an element it never recorded", () => {
    const { zone, first, outside } = setup();
    const targets = leaveDragTarget(zone, enterDragTarget([], first), outside);
    expect(targets).toEqual([first]);
  });
});
