import styles from "./template.module.css";

/* A template remounts on every navigation, so the new route settles in instead of snapping. */
export default function DashboardTemplate({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className={styles.routeEnter}>{children}</div>;
}
