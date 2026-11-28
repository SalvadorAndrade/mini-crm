// requireUser() once per request for the /app layout and its pages (React cache), still the server-side barrier.
import { cache } from "react";
import { requireUser } from "@/auth/guards";

export const currentUser = cache(requireUser);
