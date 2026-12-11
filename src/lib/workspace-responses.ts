import "server-only";
import { apiError, emptyNotFound } from "./http/route";

type FolderFailure = "missing" | "missing-parent" | "duplicate" | "cycle";
type ItemFailure = "missing" | "conflict" | "missing-folder" | "upload-expired";

export function folderResponse(status: FolderFailure) {
  switch (status) {
    case "missing": return emptyNotFound();
    case "missing-parent": return apiError("The parent folder no longer exists or is in the trash.", 404);
    case "duplicate": return apiError("A folder with this name already exists here.", 409);
    case "cycle": return apiError("A folder cannot be moved into itself or one of its subfolders.", 409);
  }
}

export function itemResponse(status: ItemFailure) {
  switch (status) {
    case "missing": return emptyNotFound();
    case "conflict": return apiError("This item changed in another tab. Reload it before saving again.", 409);
    case "missing-folder": return apiError("The folder no longer exists or is in the trash.", 404);
    case "upload-expired": return apiError("The upload expired before it was saved. Save again.", 409);
  }
}
