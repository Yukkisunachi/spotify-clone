import { createSupabaseServer } from "@/lib/supabaseServer";
import { Song } from "../types";

const getLikedSongs = async (): Promise<Song[]> => {
  const supabase = createSupabaseServer();

  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return [];
  }

  const { data, error } = await (supabase as any)
    .from("liked_songs")
    .select("*, songs(*)")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.log(error.message);
    return [];
  }

  if (!data) {
    return [];
  }

  return data.map((item: any) => ({ ...item.songs }));
};

export default getLikedSongs;