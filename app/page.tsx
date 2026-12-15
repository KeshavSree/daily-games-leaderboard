import "@fontsource/bodoni-moda/latin-900.css";
import "@fontsource-variable/archivo";
import type { Metadata } from "next";
import PartyRoom from "@/components/party-room";
import { stickerDefaults, stickerImagePath } from "@/lib/party";
import "./party/party.css";
import "./party/rooms.css";

const description = "Race through a lineup of daily games with friends.";
export const metadata: Metadata = {
  title: "Gauntlet",
  description,
  openGraph: { title: "Gauntlet", description, siteName: "Gauntlet" },
  twitter: { card: "summary", title: "Gauntlet", description },
};

export default async function PartyPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const { room } = await searchParams;
  return (
    <>
      {Array.from(stickerDefaults.keys(), (key) => (
        <link key={key} rel="preload" as="image" href={stickerImagePath(key)} />
      ))}
      <PartyRoom
        initialCode={
          typeof room === "string" ? room.toUpperCase().slice(0, 6) : ""
        }
      />
    </>
  );
}
