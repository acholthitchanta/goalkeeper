import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export default function Cover({client, path, index, file}: {
  client: SupabaseClient; path?: string | null; index: number; file?: File;
}) {
  const [image,setImage] = useState("");
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let url = "";
    async function load() {
      const blob = file ?? (path ? (await client.storage.from("goal-photos").download(path)).data : null);
      if (!active) return;
      if (blob) {
        url = URL.createObjectURL(blob);
        setImage(url);
      } else if (path) setFailed(true);
    }
    void load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [client, path, file]);
  // While a photo downloads, show a plain gray box with a small spinner instead of the placeholder art.
  if (!image && !failed && (path || file)) return <span className="cover loading" role="status" aria-label="Loading photo">
    <i className="spinner"/>
  </span>;
  return <span className={"cover art"+index%4} style={image ? {backgroundImage:"url("+image+")"} : undefined}>
    {!image && <span>{failed ? "photo unavailable" : String(index+1).padStart(2,"0")}</span>}
  </span>;
}
