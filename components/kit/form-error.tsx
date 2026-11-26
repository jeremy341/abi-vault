"use client";

import { useEffect, useRef } from "react";

/** The error of a dialog form. A dialog scrolls, so a new message is brought into view, once. */
export function FormError({ message }: { message: string }) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) node.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  if (!message) return null;
  return (
    <div ref={node} className="ui-alert" data-tone="danger" role="alert">
      <span className="ui-alert-text">{message}</span>
    </div>
  );
}
