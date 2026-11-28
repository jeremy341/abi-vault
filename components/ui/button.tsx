import { Button as ButtonPrimitive } from "@base-ui/react/button";

import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

/** The attributes that make any element (a link, a trigger) look like a kit button. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", className?: string) {
  return { className: cn("ui-btn", className), "data-variant": variant, "data-size": size };
}

type ButtonProps = ButtonPrimitive.Props & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Square button holding only an icon; give it an aria-label. */
  iconOnly?: boolean;
  block?: boolean;
};

function Button({ className, variant = "secondary", size = "md", iconOnly, block, ...props }: ButtonProps) {
  const resolvedClassName = typeof className === "function"
    ? (state: ButtonPrimitive.State) => cn("ui-btn", className(state))
    : cn("ui-btn", className);

  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-icon={iconOnly || undefined}
      data-block={block || undefined}
      className={resolvedClassName}
      {...props}
    />
  );
}

export { Button };
