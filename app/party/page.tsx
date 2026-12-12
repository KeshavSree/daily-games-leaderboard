import "@fontsource/bodoni-moda/latin-900.css";
import "@fontsource-variable/archivo";
import type { Metadata } from "next";
import PartyRoom from "@/components/party-room";
import "./party.css";
import "./rooms.css";

export const metadata: Metadata = {
  title: "Gauntlet",
  description: "Race through a lineup of daily games with friends.",
  openGraph: { title: "Gauntlet" },
  twitter: { card: "summary", title: "Gauntlet" },
};

export default async function PartyPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const { room } = await searchParams;
  return (
    <PartyRoom
      initialCode={
        typeof room === "string" ? room.toUpperCase().slice(0, 6) : ""
      }
    />
  );
}
