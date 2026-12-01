import { createSupabaseServer } from "@/lib/supabaseServer";
import { Song } from "../types";
import getSongs from "./getSongs";

const getSongsByTitle = async (title: string): Promise<Song[]> => {
  const supabase = createSupabaseServer();

  if (!title) {
    const allSongs = await getSongs();
    return allSongs;
  }

  const { data, error } = await (supabase as any)
    .from("songs")
    .select("*")
    .ilike("title", `%${title}%`)
    .order("created_at", { ascending: false });

  if (error) {
    console.log(error.message);
  }

  return (data as Song[]) || [];
};

export default getSongsByTitle;