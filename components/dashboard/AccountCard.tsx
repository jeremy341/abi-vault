"use client";

import { Banknote, Plus } from "lucide-react";
import styles from "./AccountCard.module.css";
import { maskCardNumber } from "@/lib/card-format";

type AccountCardVariant = "cash" | "add";
export type AccountCardDetails = {
  accountName: string;
  cardNumber: string;
  holder: string;
  expiry: string;
  color: string;
};

type AccountCardProps = {
  variant?: AccountCardVariant;
  cardColor?: string;
  details?: Partial<AccountCardDetails>;
};

export default function AccountCard({
  variant = "cash",
  cardColor,
  details,
}: AccountCardProps) {
  const accountName = details?.accountName || "Kasse";
  const cardNumber = details?.cardNumber
    ? maskCardNumber(details.cardNumber)
    : "•••• •••• •••• ••••";
  const holder = details?.holder || "Nicht festgelegt";
  const expiry = details?.expiry || "k. A.";
  const isLightCard = cardColor === "#e9e9e7" || cardColor === "#9a8d78";
  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = (event.clientX - bounds.left) / bounds.width;
    const relativeY = (event.clientY - bounds.top) / bounds.height;
    const rotateX = (0.5 - relativeY) * 8;
    const rotateY = (relativeX - 0.5) * 8;

    event.currentTarget.style.setProperty(
      "--tilt-x",
      `${rotateX.toFixed(2)}deg`,
    );
    event.currentTarget.style.setProperty(
      "--tilt-y",
      `${rotateY.toFixed(2)}deg`,
    );
  }

  function resetTilt(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.setProperty("--tilt-x", "0deg");
    event.currentTarget.style.setProperty("--tilt-y", "0deg");
  }

  return (
    <div
      key={variant}
      className={`${styles.cardFrame} relative aspect-[340/196] w-full max-w-[340px] min-[2200px]:max-w-[440px]`}
    >
      {variant === "add" ? (
        <div className={`${styles.card} ${styles.addCard}`} aria-hidden="true">
          <span className={styles.addCardMark}><Banknote /></span>
          <span className={styles.cardTag}>Kasse</span>
          <Plus className={styles.addCardPlus} />
        </div>
      ) : (
        <div
          className={`${styles.card} ${isLightCard ? styles.cardLight : ""} relative aspect-[340/196] w-full max-w-[340px] overflow-hidden min-[2200px]:max-w-[440px]`}
          style={
            cardColor
              ? ({ "--card-color": cardColor } as React.CSSProperties)
              : undefined
          }
          onPointerMove={handlePointerMove}
          onPointerLeave={resetTilt}
        >
          <div
            className={`${styles.cardContent} ${isLightCard ? styles.cardLightContent : ""}`}
          >
            <div className={styles.cardHeader}>
              <span className={styles.cashMark} aria-hidden="true">
                <Banknote />
              </span>
              <span className={styles.cardName}>
                {accountName}
              </span>
              <span className={styles.cardTag}>Kasse</span>
            </div>

            <strong
              className={`${styles.cardNumber} whitespace-nowrap font-medium tracking-[0.1em] tabular-nums`}
            >
              {cardNumber}
            </strong>

            <div className={styles.cardMeta}>
              <div>
                <span className={styles.cardMetaLabel}>
                  Verantwortlich
                </span>
                <span className={styles.cardMetaValue}>{holder}</span>
              </div>

              <div>
                <span className={styles.cardMetaLabel}>
                  Gültig bis
                </span>
                <span className={styles.cardMetaValue}>{expiry}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
