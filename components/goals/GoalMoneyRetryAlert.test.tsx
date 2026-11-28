import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GoalMoneyRetryAlert } from "./GoalMoneyRetryAlert";

describe("goal contribution load error", () => {
  it("offers a retry when the contribution data fails to load", () => {
    const markup = renderToStaticMarkup(
      <GoalMoneyRetryAlert message="Die Beiträge konnten nicht geladen werden." loading={false} onRetry={() => {}} />,
    );

    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Erneut versuchen");
    expect(markup).toContain("Die Beiträge konnten nicht geladen werden.");
  });

  it("disables the retry action and announces loading during a retry", () => {
    const markup = renderToStaticMarkup(
      <GoalMoneyRetryAlert message="Die Beiträge konnten nicht geladen werden." loading onRetry={() => {}} />,
    );

    expect(markup).toContain("Wird geladen …");
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("disabled");
  });
});
