import Link from "next/link";

export default function AbiLogo() {
  return (
    <Link href="/" className="shell-brand" aria-label="Abi Vault Startseite">
      <span className="shell-mark" aria-hidden="true">A</span>
      <span className="shell-brand-text">
        <b>Abi Vault</b>
      </span>
    </Link>
  );
}
