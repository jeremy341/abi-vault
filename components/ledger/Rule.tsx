import { cn } from "@/lib/utils";
import styles from "./ledger.module.css";

export function Rule({
  weight = "hairline",
  className,
}: {
  weight?: "soft" | "hairline" | "ink" | "double";
  className?: string;
}) {
  return (
    <hr
      className={cn(styles.rule, className)}
      data-weight={weight === "hairline" ? undefined : weight}
    />
  );
}
