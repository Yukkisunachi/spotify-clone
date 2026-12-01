import { createSupabaseServer } from "@/lib/supabaseServer";
import { Song } from "../types";

const getSongsByUserId = async (): Promise<Song[]> => {
  const supabase = createSupabaseServer();

  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return [];
  }

  const { data, error } = await (supabase as any)
    .from("songs")
    .select("*")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.log(error.message);
  }

  return (data as Song[]) || [];
};

export default getSongsByUserId;