import { createSupabaseServer } from "@/lib/supabaseServer";
import { Song } from "@/types";

const getSongs = async (): Promise<Song[]> => {
  const supabase = createSupabaseServer();

  const { data, error } = await supabase
    .from("songs")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.log(error.message);
  }

  return (data as any) || [];
};

export default getSongs;