import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardForm, cardColors, validateCardForm } from "./CardForm";

describe("cash register color picker", () => {
  it("shows the selected color and avoids native title tooltips", () => {
    const markup = renderToStaticMarkup(
      <CardForm
        values={{ accountName: "", cardNumber: "", holder: "", expiry: "" }}
        errors={{}}
        color={cardColors[0].value}
        nameLimit={26}
        fallbackName="Neue Kasse"
        onColor={() => {}}
        onValue={() => {}}
        onExpiry={() => {}}
      />,
    );

    expect(markup).toContain("Kartenfarbe: Schwarz");
    expect(markup).toContain('aria-label="Schwarz auswählen"');
    expect(markup).not.toContain('title="Schwarz"');
  });
});

describe("cash register form rules", () => {
  const empty = { accountName: "Abiball", cardNumber: "", holder: "", expiry: "" };

  it("needs only a name, because the card is artwork", () => {
    expect(validateCardForm(empty)).toEqual({});
    expect(validateCardForm({ ...empty, accountName: " " })).toHaveProperty("accountName");
  });

  it("rejects a half filled card number or a past expiry", () => {
    expect(validateCardForm({ ...empty, cardNumber: "1234" })).toHaveProperty("cardNumber");
    expect(validateCardForm({ ...empty, expiry: "01/20" })).toHaveProperty("expiry");
  });
});
