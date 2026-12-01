import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AccountCard from "./AccountCard";

describe("cash register artwork", () => {
  it("uses the original cash card face without exposing the full card number", () => {
    const markup = renderToStaticMarkup(
      <AccountCard details={{ accountName: "Abiball", cardNumber: "1234567890122048" }} />
    );

    expect(markup).toContain('src="/cards/bank-account.svg"');
    expect(markup).toContain("Abiball");
    expect(markup).toContain("1234 **** **** 2048");
    expect(markup).not.toContain("123456789012");
  });

  it("uses the outlined plus artwork for the add variant", () => {
    const markup = renderToStaticMarkup(<AccountCard variant="add" />);

    expect(markup).toContain('src="/cards/add-card.svg"');
    expect(markup).toContain('alt="Karte hinzufügen"');
  });
});
