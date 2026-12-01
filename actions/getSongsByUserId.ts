import { createSupabaseServer } from "@/lib/supabaseServer";
import { Song } from "@/types";

const getSongsByUserId = async (): Promise<Song[]> => {
  const supabase = createSupabaseServer();

  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return [];
  }

  const { data, error } = await supabase
    .from("songs")
    .select("*")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.log(error.message);
  }

  return (data as any) || [];
};

export default getSongsByUserId;