import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardForm, cardColors } from "./CardForm";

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
