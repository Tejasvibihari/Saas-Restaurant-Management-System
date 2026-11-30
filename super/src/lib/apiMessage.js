import { isAxiosError } from "./axiosClient";

/**
 * Turns any request error into a sentence that is safe to show to the user.
 * Prefers the `{ message }` the API sends back.
 */
export default function apiMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!isAxiosError(error)) return error?.message || fallback;
  if (!error.response) {
    return "Unable to reach the server. Check your connection and try again.";
  }
  const apiText = error.response.data?.message;
  if (typeof apiText === "string" && apiText) return apiText;
  if (error.response.status === 401 || error.response.status === 403) {
    return "Your session has expired or you don't have access. Please sign in again.";
  }
  return fallback;
}
