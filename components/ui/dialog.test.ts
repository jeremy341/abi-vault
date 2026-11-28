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
