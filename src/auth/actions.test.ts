// The email-link actions ask Supabase to return to APP_URL/auth/confirm in each environment: what ends up as
// redirect_to in the confirmation and recovery emails (when the hosted project lists it in Redirect URLs).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = { signUp: vi.fn(), resetPasswordForEmail: vi.fn() };
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock("@/db/client", () => ({ getDb: vi.fn() }));
vi.mock("./supabase", async (original) => ({
  ...(await original<typeof import("./supabase")>()),
  createSupabaseServerClient: async () => ({ auth }),
}));

const { forgotPasswordAction, signUpAction } = await import("./actions");

const form = (email: string) => {
  const data = new FormData();
  data.set("email", email);
  return data;
};

beforeEach(() => {
  auth.signUp.mockResolvedValue({ error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe.each([
  ["local development", undefined, "http://localhost:3000", "http://localhost:3000/auth/confirm"],
  ["evaluation on Render", "true", "https://crm.example.test", "https://crm.example.test/auth/confirm"],
])("%s", (_name, render, appUrl, expected) => {
  beforeEach(() => {
    vi.stubEnv("RENDER", render);
    vi.stubEnv("APP_URL", appUrl);
  });

  it("sign-up asks for the confirmation link to return to APP_URL/auth/confirm", async () => {
    await expect(signUpAction(form("alta@example.test"))).rejects.toThrow("redirect:/signup?sent=1");
    expect(auth.signUp).toHaveBeenCalledOnce();
    expect(auth.signUp.mock.calls[0][0]).toMatchObject({ email: "alta@example.test", options: { emailRedirectTo: expected } });
  });

  it("recovery asks for the link to return to APP_URL/auth/confirm", async () => {
    await expect(forgotPasswordAction(form("alta@example.test"))).rejects.toThrow("redirect:/forgot-password?sent=1");
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("alta@example.test", { redirectTo: expected });
  });
});

it("on Render with a loopback APP_URL nothing is sent to Supabase", async () => {
  vi.stubEnv("RENDER", "true");
  vi.stubEnv("APP_URL", "http://localhost:3000");
  await expect(signUpAction(form("alta@example.test"))).rejects.toThrow(/public origin on Render/);
  await expect(forgotPasswordAction(form("alta@example.test"))).rejects.toThrow(/public origin on Render/);
  expect(auth.signUp).not.toHaveBeenCalled();
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
});
