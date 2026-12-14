import Leaderboard from "../leaderboard/page";
export const dynamic = "force-dynamic";
export default function Extension() {
  return <Leaderboard searchParams={Promise.resolve({ tab: "extension" })} />;
}
