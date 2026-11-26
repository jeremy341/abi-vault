import Link from "next/link";
import { AbiMark } from "@/components/AbiMark";

export default function AbiLogo() {
  return (
    <Link href="/" className="shell-brand" aria-label="Abi Vault Startseite">
      <AbiMark className="shell-mark" />
      <span className="shell-brand-text">
        <b>Abi Vault</b>
      </span>
    </Link>
  );
}
