// Feedback next to a form. Tone is conveyed by icon and text; the colour is only a border (error red fails 4.5:1 as text).
import { AlertIcon, CheckIcon } from "@/components/icons";

export function FormMessage({ tone, children }: { tone: "error" | "status"; children: React.ReactNode }) {
  const isError = tone === "error";
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-control border border-l-4 border-line bg-surface px-3 py-2 text-ink ${isError ? "border-l-error" : "border-l-success"}`}
    >
      {isError ? <AlertIcon className="mt-0.5 size-5 shrink-0" /> : <CheckIcon className="mt-0.5 size-5 shrink-0" />}
      <span>{children}</span>
    </p>
  );
}
