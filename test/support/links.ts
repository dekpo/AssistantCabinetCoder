/**
 * Lot P6d: a symbolic link for a test. Windows refuses one to an ordinary account without its
 * Developer Mode, which the product never needs: the case that rests on the link is then skipped
 * with its reason. Every other system must create it, and any other failure stays a failure.
 */
import { promises as fs } from "node:fs";

export const NO_LINKS = "Windows refuses symbolic links to this account (no Developer Mode)";

/** Creates the link; `false` when Windows refuses it for want of the right, and only then. */
export async function tryLink(target: string, link: string): Promise<boolean> {
  try {
    await fs.symlink(target, link);
    return true;
  } catch (error) {
    if (process.platform === "win32" && (error as NodeJS.ErrnoException).code === "EPERM") {
      return false;
    }
    throw error;
  }
}

/**
 * A link to a folder. Windows has one of its own, the junction, that asks for no right: the case
 * is played everywhere.
 */
export function linkFolder(target: string, link: string): Promise<void> {
  return fs.symlink(target, link, "junction");
}
