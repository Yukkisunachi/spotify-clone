"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import Button from "@/components/Button";
import Header from "@/components/Header";
import Input from "@/components/Input";
import useAuthModal from "@/hooks/useAuthModal";
import { useUser } from "@/hooks/useUser";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const makeCode = () =>
  Array.from({ length: 6 }, () =>
    CHARS.charAt(Math.floor(Math.random() * CHARS.length))
  ).join("");

export default function RoomLobby() {
  const router = useRouter();
  const authModal = useAuthModal();
  const { user } = useUser();
  const [code, setCode] = useState("");

  const startRoom = () => {
    if (!user) return authModal.onOpen();
    router.push(`/room/${makeCode()}?host=1`);
  };

  const joinRoom = () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    if (!user) return authModal.onOpen();
    router.push(`/room/${c}`);
  };

  return (
    <div className="bg-neutral-900 rounded-lg h-full w-full overflow-hidden overflow-y-auto">
      <Header className="from-neutral-900">
        <div className="mb-2 flex flex-col gap-y-2">
          <h1 className="text-white text-3xl font-semibold">Listen Together</h1>
          <p className="text-neutral-400">
            Listen in sync with friends, with comments and reactions.
          </p>
        </div>
      </Header>
      <div className="px-6 pb-10 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
        <div className="bg-neutral-800 rounded-lg p-6 flex flex-col gap-y-3">
          <h2 className="text-xl font-semibold">Start a room</h2>
          <p className="text-neutral-400 text-sm">
            You'll be the host and pick the songs.
          </p>
          <Button onClick={startRoom}>Start a room</Button>
        </div>
        <div className="bg-neutral-800 rounded-lg p-6 flex flex-col gap-y-3">
          <h2 className="text-xl font-semibold">Join a room</h2>
          <Input
            placeholder="Enter room code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") joinRoom();
            }}
          />
          <Button onClick={joinRoom}>Join</Button>
        </div>
      </div>
    </div>
  );
}