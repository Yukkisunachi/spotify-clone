"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FaPause,
  FaPlay,
  FaStepBackward,
  FaStepForward,
} from "react-icons/fa";
import type { RealtimeChannel } from "@supabase/supabase-js";

import useAuthModal from "@/hooks/useAuthModal";
import usePlayer from "@/hooks/usePlayer";
import { useUser } from "@/hooks/useUser";
import { useSupabase } from "@/providers/SupabaseProvider";
import { Song } from "@/types";

import MediaItem from "./MediaItem";

interface RoomClientProps {
  code: string;
  isHost: boolean;
}

type ChatMessage = { id: string; name: string; text: string };
type Floating = { id: string; emoji: string; left: number };
type Member = { name: string; host: boolean };

const EMOJIS = ["❤️", "🔥", "👏", "😂", "😮", "🎶"];

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const fmt = (s: number) => {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${sec}`;
};

const RoomClient: React.FC<RoomClientProps> = ({ code, isHost }) => {
  const supabase = useSupabase();
  const { user, isLoading } = useUser();
  const authModal = useAuthModal();
  const resetPlayer = usePlayer((s) => s.reset);

  const [songs, setSongs] = useState<Song[]>([]);
  const [joined, setJoined] = useState(false);
  const [activeId, setActiveId] = useState<string | undefined>(undefined);
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [floating, setFloating] = useState<Floating[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [text, setText] = useState("");
  const [needsTap, setNeedsTap] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const songsRef = useRef<Song[]>([]);
  const loadedIdRef = useRef<string | undefined>(undefined);
  const pendingRef = useRef<any>(null);
  const endedRef = useRef<(() => void) | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const name =
    user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Guest";

  const getUrl = (song: Song) =>
    supabase.storage.from("songs").getPublicUrl(song.song_path).data.publicUrl;

  const loadSong = (song: Song) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (loadedIdRef.current !== song.id) {
      loadedIdRef.current = song.id;
      audio.src = getUrl(song);
      setActiveId(song.id);
      setTime(0);
    }
  };

  const syncTo = (position: number, playing: boolean) => {
    const audio = audioRef.current;
    if (!audio) return;

    const go = () => {
      if (Math.abs(audio.currentTime - position) > 1.5) {
        audio.currentTime = position;
      }
      if (playing) {
        audio.play().catch(() => setNeedsTap(true));
      } else {
        audio.pause();
      }
    };

    if (audio.readyState >= 1) {
      go();
    } else {
      audio.addEventListener("loadedmetadata", go, { once: true });
    }
  };

  const handleState = (p: {
    songId?: string;
    playing: boolean;
    position: number;
  }) => {
    if (!p.songId) return;
    const song = songsRef.current.find((s) => s.id === p.songId);
    if (!song) {
      pendingRef.current = p;
      return;
    }
    loadSong(song);
    syncTo(p.position, p.playing);
  };

  const broadcastState = () => {
    const audio = audioRef.current;
    if (!audio || !channelRef.current) return;
    channelRef.current.send({
      type: "broadcast",
      event: "state",
      payload: {
        songId: loadedIdRef.current,
        playing: !audio.paused,
        position: audio.currentTime,
      },
    });
  };

  const hostPlay = (song: Song) => {
    const audio = audioRef.current;
    if (!audio) return;
    loadSong(song);
    audio.currentTime = 0;
    audio.play().catch(() => setNeedsTap(true));
    broadcastState();
  };

  const stepSong = (dir: 1 | -1) => {
    const list = songsRef.current;
    if (!list.length) return;
    const i = list.findIndex((s) => s.id === loadedIdRef.current);
    const next = list[(i + dir + list.length) % list.length];
    hostPlay(next);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !loadedIdRef.current) return;
    if (audio.paused) {
      audio.play().catch(() => setNeedsTap(true));
    } else {
      audio.pause();
    }
    broadcastState();
  };

  endedRef.current = () => {
    if (isHost) stepSong(1);
  };

  const spawnReaction = (emoji: string) => {
    const id = uid();
    const left = 10 + Math.random() * 80;
    setFloating((f) => [...f, { id, emoji, left }]);
    setTimeout(() => {
      setFloating((f) => f.filter((x) => x.id !== id));
    }, 2500);
  };

  const sendReaction = (emoji: string) => {
    spawnReaction(emoji);
    channelRef.current?.send({
      type: "broadcast",
      event: "reaction",
      payload: { emoji },
    });
  };

  const sendChat = () => {
    const t = text.trim();
    if (!t) return;
    const msg: ChatMessage = { id: uid(), name, text: t };
    setMessages((m) => [...m, msg]);
    channelRef.current?.send({
      type: "broadcast",
      event: "chat",
      payload: msg,
    });
    setText("");
  };

  const join = () => {
    if (!user) {
      return authModal.onOpen();
    }

    setJoined(true);

    const channel = supabase.channel(`room:${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: user.id },
      },
    });

    channel
      .on("broadcast", { event: "state" }, (msg: any) => {
        if (!isHost) handleState(msg.payload);
      })
      .on("broadcast", { event: "hello" }, () => {
        if (isHost) broadcastState();
      })
      .on("broadcast", { event: "chat" }, (msg: any) => {
        setMessages((m) => [...m, msg.payload]);
      })
      .on("broadcast", { event: "reaction" }, (msg: any) => {
        spawnReaction(msg.payload.emoji);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setMembers(Object.values(state).map((arr: any) => arr[0] as Member));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ name, host: isHost });
          channel.send({ type: "broadcast", event: "hello", payload: {} });
        }
      });

    channelRef.current = channel;
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/room/${code}`
      );
      toast.success("Invite link copied");
    } catch {
      toast.error("Couldn't copy, share the code instead");
    }
  };

  // Close the main bottom player when entering a room
  useEffect(() => {
    resetPlayer();
  }, [resetPlayer]);

  // Audio element
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;

    const onTime = () => setTime(audio.currentTime);
    const onMeta = () => setDuration(audio.duration);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => endedRef.current?.();

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.pause();
    };
  }, []);

  // Load the song list
  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase
        .from("songs")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        toast.error(error.message);
        return;
      }

      const list = (data as any) || [];
      songsRef.current = list;
      setSongs(list);

      if (pendingRef.current) {
        const p = pendingRef.current;
        pendingRef.current = null;
        handleState(p);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  // Host re-broadcasts every 5 seconds so listeners stay in sync
  useEffect(() => {
    if (!joined || !isHost) return;
    const t = setInterval(() => broadcastState(), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, isHost]);

  // Leave the room cleanly
  useEffect(() => {
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [supabase]);

  // Keep chat scrolled to the newest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeSong = songs.find((s) => s.id === activeId);

  if (!joined) {
    return (
      <div className="px-6 pb-10">
        <div className="max-w-md mx-auto bg-neutral-800 rounded-lg p-8 flex flex-col items-center gap-y-4 text-center">
          <p className="text-neutral-400 text-sm">Room code</p>
          <p className="text-4xl font-bold tracking-widest">{code}</p>
          <p className="text-neutral-400 text-sm">
            {isHost
              ? "You're the host. You'll choose the songs and everyone else follows along."
              : "Join to listen along with the host."}
          </p>
          <button
            onClick={join}
            disabled={isLoading}
            className="w-full rounded-full bg-green-500 text-black font-bold py-3 hover:opacity-75 transition disabled:opacity-50"
          >
            {user ? "Join room" : "Log in to join"}
          </button>
          <button
            onClick={copyLink}
            className="text-sm text-neutral-400 hover:text-white transition"
          >
            Copy invite link
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-10">
      <style>{`
        @keyframes floatUp {
          0% { transform: translateY(0) scale(0.8); opacity: 0; }
          15% { opacity: 1; }
          100% { transform: translateY(-220px) scale(1.4); opacity: 0; }
        }
      `}</style>

      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-neutral-400 text-sm">Room</p>
          <p className="text-2xl font-bold tracking-widest">{code}</p>
        </div>
        <button
          onClick={copyLink}
          className="rounded-full bg-white text-black px-5 py-2 text-sm font-medium hover:opacity-75 transition"
        >
          Copy invite link
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2 flex flex-col gap-y-4">
          <div className="relative bg-neutral-800 rounded-lg p-6 overflow-hidden">
            <div className="pointer-events-none absolute inset-0">
              {floating.map((f) => (
                <span
                  key={f.id}
                  className="absolute bottom-2 text-3xl"
                  style={{
                    left: `${f.left}%`,
                    animation: "floatUp 2.5s ease-out forwards",
                  }}
                >
                  {f.emoji}
                </span>
              ))}
            </div>

            <p className="text-neutral-400 text-sm mb-1">Now playing</p>
            {activeSong ? (
              <>
                <p className="text-xl font-semibold truncate">
                  {activeSong.title}
                </p>
                <p className="text-neutral-400 truncate">{activeSong.author}</p>
              </>
            ) : (
              <p className="text-neutral-400">
                {isHost
                  ? "Pick a song below to start."
                  : "Waiting for the host to start a song..."}
              </p>
            )}

            <div className="mt-4 h-1 bg-neutral-600 rounded-full overflow-hidden">
              <div
                className="h-full bg-white"
                style={{
                  width: duration ? `${(time / duration) * 100}%` : "0%",
                }}
              />
            </div>
            <div className="flex justify-between text-xs text-neutral-400 mt-1">
              <span>{fmt(time)}</span>
              <span>{fmt(duration)}</span>
            </div>

            <div className="mt-4 flex items-center justify-center gap-x-6">
              {isHost ? (
                <>
                  <FaStepBackward
                    onClick={() => stepSong(-1)}
                    size={24}
                    className="text-neutral-400 cursor-pointer hover:text-white transition"
                  />
                  <button
                    onClick={togglePlay}
                    className="h-10 w-10 flex items-center justify-center rounded-full bg-white"
                  >
                    {isPlaying ? (
                      <FaPause className="text-black" />
                    ) : (
                      <FaPlay className="text-black ml-0.5" />
                    )}
                  </button>
                  <FaStepForward
                    onClick={() => stepSong(1)}
                    size={24}
                    className="text-neutral-400 cursor-pointer hover:text-white transition"
                  />
                </>
              ) : (
                <p className="text-sm text-neutral-400">
                  The host controls playback
                </p>
              )}
            </div>

            {needsTap && (
              <div className="mt-4 text-center">
                <button
                  onClick={() => {
                    audioRef.current?.play().catch(() => {});
                    setNeedsTap(false);
                  }}
                  className="rounded-full bg-green-500 text-black font-bold px-5 py-2 hover:opacity-75 transition"
                >
                  Tap to start audio
                </button>
              </div>
            )}

            <div className="mt-6 flex items-center justify-center gap-x-3">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => sendReaction(emoji)}
                  className="text-2xl hover:scale-125 transition"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {isHost && (
            <div className="bg-neutral-800 rounded-lg p-4">
              <p className="text-neutral-400 text-sm mb-2">Pick a song</p>
              {songs.length === 0 ? (
                <p className="text-neutral-400">
                  No songs yet. Upload some from the home page first.
                </p>
              ) : (
                <div className="flex flex-col gap-y-1 max-h-72 overflow-y-auto">
                  {songs.map((song) => (
                    <MediaItem
                      key={song.id}
                      data={song}
                      onClick={() => hostPlay(song)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-y-4">
          <div className="bg-neutral-800 rounded-lg p-4">
            <p className="text-neutral-400 text-sm mb-2">
              Listeners ({members.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {members.map((m, i) => (
                <span
                  key={`${m.name}-${i}`}
                  className="rounded-full bg-neutral-700 px-3 py-1 text-sm"
                >
                  {m.name}
                  {m.host ? " (host)" : ""}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-neutral-800 rounded-lg p-4 flex flex-col">
            <p className="text-neutral-400 text-sm mb-2">Chat</p>
            <div className="h-64 overflow-y-auto flex flex-col gap-y-2 mb-3">
              {messages.length === 0 && (
                <p className="text-neutral-500 text-sm">
                  No messages yet. Say hi!
                </p>
              )}
              {messages.map((m) => (
                <div key={m.id} className="text-sm">
                  <span className="font-semibold text-green-500">
                    {m.name}:{" "}
                  </span>
                  <span className="break-words">{m.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <div className="flex gap-x-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendChat();
                }}
                placeholder="Write a comment..."
                className="flex-1 rounded-md bg-neutral-700 px-3 py-2 text-sm focus:outline-none"
              />
              <button
                onClick={sendChat}
                className="rounded-md bg-green-500 text-black font-bold px-4 text-sm hover:opacity-75 transition"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoomClient;