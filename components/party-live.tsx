"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveOffer, PartyRelay, RoomView, Round } from "@/lib/party";
import { localSdp, makePartyPeer } from "@/lib/party-peer";

export type RoomMutation = (
  action: string,
  values?: Record<string, unknown>,
) => Promise<RoomView>;

function Feed({ stream }: { stream: MediaStream }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.srcObject = stream;
    return () => {
      element.srcObject = null;
    };
  }, [stream]);
  return (
    <video ref={video} autoPlay muted playsInline className="party-preview" />
  );
}

export function HostFeeds({
  round,
  offers,
  players,
  relay,
  mutate,
}: {
  round: Round;
  offers: LiveOffer[];
  players: RoomView["players"];
  relay?: PartyRelay;
  mutate: RoomMutation;
}) {
  const connections = useRef(new Map<string, RTCPeerConnection>());
  const [feeds, setFeeds] = useState<Record<string, MediaStream>>({});

  useEffect(() => {
    const peers = connections.current;
    return () => {
      for (const peer of peers.values()) peer.close();
      peers.clear();
    };
  }, []);

  useEffect(() => {
    if (!window.RTCPeerConnection) return;
    const peers = connections.current;
    for (const [id, peer] of peers) {
      if (!offers.some((offer) => offer.id === id)) {
        peer.close();
        peers.delete(id);
      }
    }
    for (const offer of offers) {
      if (peers.has(offer.id)) continue;
      // Reopen a previously answered connection by toggling live view after a host reload.
      if (offer.answer) continue;
      const peer = makePartyPeer(relay);
      peers.set(offer.id, peer);
      peer.ontrack = (event) => {
        const stream = event.streams[0] ?? new MediaStream([event.track]);
        if (peer.signalingState !== "closed")
          setFeeds((current) => ({ ...current, [offer.id]: stream }));
      };
      void (async () => {
        await peer.setRemoteDescription({ type: "offer", sdp: offer.offer });
        const sdp = await localSdp(peer, await peer.createAnswer());
        await mutate("answer", { roundId: round.id, id: offer.id, sdp });
      })().catch(() => {
        peer.close();
        if (peers.get(offer.id) === peer) peers.delete(offer.id);
      });
    }
  }, [round.id, offers, relay, mutate]);

  return (
    <div className="party-feeds">
      {offers.length === 0 && <p>Waiting for shared tabs to connect.</p>}
      {offers.map((offer) => (
        <div key={offer.id}>
          <strong>
            {players.find((player) => player.id === offer.playerId)?.name}
          </strong>
          {feeds[offer.id] ? (
            <Feed stream={feeds[offer.id]} />
          ) : (
            <p>Connecting video…</p>
          )}
        </div>
      ))}
    </div>
  );
}

export function usePlayerFeed(
  stream: MediaStream | null,
  live: boolean,
  roundId: string,
  offers: LiveOffer[],
  relay: PartyRelay | undefined,
  mutate: RoomMutation,
) {
  const { urls, username, credential } = relay ?? {};
  const connection = useRef<{
    id: string;
    peer: RTCPeerConnection;
    answered: boolean;
  } | null>(null);
  useEffect(() => {
    if (!stream || !live || !window.RTCPeerConnection) return;
    const peer = makePartyPeer(
      urls && username && credential
        ? { urls, username, credential }
        : undefined,
    );
    const session = { id: crypto.randomUUID(), peer, answered: false };
    connection.current = session;
    for (const track of stream.getVideoTracks()) peer.addTrack(track, stream);
    let retry: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const sdp = await localSdp(peer, await peer.createOffer());
      async function send() {
        if (connection.current !== session) return;
        try {
          await mutate("offer", { roundId, id: session.id, sdp });
        } catch {
          retry = setTimeout(() => void send(), 1500);
        }
      }
      await send();
    })().catch(() => peer.close());
    return () => {
      clearTimeout(retry);
      connection.current = null;
      peer.close();
    };
  }, [live, mutate, roundId, stream, urls, username, credential]);

  useEffect(() => {
    const session = connection.current;
    const answer = offers.find((offer) => offer.id === session?.id)?.answer;
    if (!session || !answer || session.answered) return;
    session.answered = true;
    void session.peer
      .setRemoteDescription({ type: "answer", sdp: answer })
      .catch(() => session.peer.close());
  }, [offers]);
}
