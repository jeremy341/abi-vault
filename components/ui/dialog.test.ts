import { describe, expect, it } from "vitest";
import * as dialogModule from "./dialog";

describe("dialog overlay stack", () => {
  it("routes dismissal to the nested dialog and restores the parent as topmost", () => {
    const createStack = Reflect.get(dialogModule, "createDialogOverlayStack") as
      | (() => {
          register: (overlay: object) => void;
          unregister: (overlay: object) => void;
          isTopmost: (overlay: object) => boolean;
        })
      | undefined;

    expect(typeof createStack).toBe("function");
    if (!createStack) return;

    const stack = createStack();
    const parent = {};
    const child = {};
    stack.register(parent);
    stack.register(child);

    expect(stack.isTopmost(child)).toBe(true);
    expect(stack.isTopmost(parent)).toBe(false);

    stack.unregister(child);

    expect(stack.isTopmost(parent)).toBe(true);
  });
});


describe("dialog visual viewport insets", () => {
  const insets = (height: number, offsetTop = 0, scale = 1) =>
    dialogModule.getOverlayViewportInsets(844, { height, offsetTop, scale });

  it("raises the bottom edge above the keyboard", () => {
    expect(insets(544)).toEqual({ top: 0, bottom: 300 });
  });

  it("keeps the visible bounds when the browser pans to a focused field", () => {
    expect(insets(544, 60)).toEqual({ top: 60, bottom: 240 });
  });

  it("allows the dynamic viewport to lay out the dialog when there is no obstruction", () => {
    expect(insets(844)).toBeNull();
    expect(insets(844, -16)).toBeNull();
  });

  it("leaves browser pinch zoom in control", () => {
    expect(insets(422, 72, 2)).toBeNull();
  });
});
