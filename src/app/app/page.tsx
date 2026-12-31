import type { Metadata } from "next";
import { AutomaWorkspace } from "@/components/app/AutomaWorkspace";
import LoadingScreen from "@/components/ui/LoadingScreen";

export const metadata: Metadata = {
  title: "Console",
  description:
    "Automa production console: real NEAR Testnet wallets with AES-256-GCM custody, SQLite ACID ledger, scrypt owner auth, 10-step fail-closed policies, and HMAC webhooks.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AppPage() {
  return (
    <>
      <LoadingScreen sessionKey="automa-console-intro" />
      <AutomaWorkspace />
    </>
  );
}
