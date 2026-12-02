import axios from "axios";

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "",
  withCredentials: true,
});

export const isAxiosError = axios.isAxiosError;
export default axiosClient;
