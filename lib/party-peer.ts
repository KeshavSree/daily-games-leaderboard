import type { PartyRelay } from "./party";

const iceServers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

export function makePartyPeer(relay?: PartyRelay) {
  return new RTCPeerConnection({
    iceServers: relay ? [...iceServers, relay] : iceServers,
  });
}

export async function localSdp(
  peer: RTCPeerConnection,
  description: RTCSessionDescriptionInit,
) {
  await peer.setLocalDescription(description);
  if (peer.iceGatheringState !== "complete") {
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        peer.removeEventListener("icegatheringstatechange", check);
        resolve();
      };
      const check = () => {
        if (peer.iceGatheringState === "complete") finish();
      };
      const timer = setTimeout(finish, 3500);
      peer.addEventListener("icegatheringstatechange", check);
      check();
    });
  }
  if (!peer.localDescription?.sdp || peer.signalingState === "closed") {
    throw new Error("The live connection was closed.");
  }
  return peer.localDescription.sdp;
}
