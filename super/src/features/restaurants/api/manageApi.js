import axiosClient from "../../../lib/axiosClient";

/**
 * Super-admin account actions on a restaurant owner. Menu / tables setup goes
 * through src/ownerPanel (the owner's own screens via the /act bridge).
 */
export const manageApi = {
  /** Permanently deletes the owner and all their data + images. */
  deleteAccount: (id, confirmText) =>
    axiosClient
      .delete(`/api/v1/super-admin/users/${id}`, { data: { confirmText } })
      .then((r) => r.data),
};
