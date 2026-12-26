import { open, unlink } from "node:fs/promises";
import { basename, extname, join, win32 } from "node:path";

/** Reserve with 'wx' atomically. Never overwrite an existing file, even concurrently.
 * The caller must supply a trusted, existing directory. */
export async function saveUnique(directory: string, filename: string, bytes: Uint8Array): Promise<string> {
  if (
    !filename || filename === "." || filename === ".." ||
    basename(filename) !== filename || win32.basename(filename) !== filename ||
    /[<>:"/\\|?*\x00-\x1F]/.test(filename) || /[. ]$/.test(filename) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(filename)
  ) throw new Error("Unsafe filename");
  const extension = extname(filename);
  const stem = extension ? filename.slice(0, -extension.length) : filename;
  for (let i = 0; i < 10_000; i++) {
    const path = join(directory, i ? `${stem}-${i}${extension}` : filename);
    let handle;
    try {
      handle = await open(path, "wx", 0o600);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw error;
    }
    try {
      await handle.writeFile(bytes);
      await handle.close();
      return path;
    } catch (error) {
      await handle.close().catch(() => undefined);
      await unlink(path).catch(() => undefined);
      throw error;
    }
  }
  throw new Error("Too many filename collisions");
}
