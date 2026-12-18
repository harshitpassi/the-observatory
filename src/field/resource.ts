export async function read(hash: string, ext: string, signal: AbortSignal) {
  const result = await fetch("/cache/" + hash + "." + ext, { signal });
  if (!result.ok) throw Error("Missing field");
  const bytes = await result.arrayBuffer();
  const checksum = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  if (checksum !== hash) throw Error("Field checksum mismatch");
  return bytes;
}
