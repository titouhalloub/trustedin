// Security note: never log the GitHub OAuth token response.
import type { NextApiRequest, NextApiResponse } from "next";
import { createPagesServerClient } from "@supabase/auth-helpers-nextjs";
import { parse, serialize } from "cookie";
import { appendCookie } from "@/lib/apiHelpers";
import { getBaseUrl } from "@/lib/baseUrl";
import { encryptToken } from "@/lib/tokenCrypto";

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET!;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const cookies = parse(req.headers.cookie || "");
  const storedState = cookies.github_oauth_state;
  const { code, state } = req.query;

  if (!state || typeof state !== "string" || state !== storedState) {
    return res.status(403).send("This GitHub sign-in link has expired. Please go back to your profile and connect again.");
  }
  if (!code || typeof code !== "string") {
    return res.status(400).send("Missing code parameter.");
  }

  try {
    const params = new URLSearchParams();
    params.append("client_id", CLIENT_ID);
    params.append("client_secret", CLIENT_SECRET);
    params.append("code", code);
    params.append("redirect_uri", `${getBaseUrl()}/api/github/callback`);

    const tokenResp = await fetch("https://github.com/login/oauth/access_token", {
      signal: AbortSignal.timeout(15000),
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const tokenData = await tokenResp.json();

    if (!tokenResp.ok || !tokenData.access_token) {
      return res.redirect("/profile/edit?error=gh_connection_failed");
    }
    const githubToken = tokenData.access_token;

    const supabase = createPagesServerClient({ req, res });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return res.redirect("/auth?error=not_signed_in");

    appendCookie(res, serialize("github_oauth_state", "", {
      httpOnly: true,
      path: "/",
      expires: new Date(0),
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    }));

    const ghProfileResp = await fetch("https://api.github.com/user", {
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/vnd.github.v3+json",
      },
    });
    const gh = await ghProfileResp.json();
    if (!ghProfileResp.ok || !gh.login) {
      console.error("Failed to fetch GitHub profile.");
      return res.redirect("/profile/edit?error=gh_connection_failed");
    }

    const { error: githubUpsertError } = await supabase.from("github_profiles").upsert({
      id: user.id,
      username: gh.login,
      token: encryptToken(githubToken),
      followers: gh.followers ?? 0,
      public_repos: gh.public_repos ?? 0,
      synced_at: new Date().toISOString(),
    });
    if (githubUpsertError) throw githubUpsertError;

    const { error: profileUpdateError } = await supabase.from("profiles")
      .update({ github_username: gh.login }).eq("id", user.id);
    if (profileUpdateError) throw profileUpdateError;

    const { error: scoreError } = await supabase.rpc("calculate_and_update_trust_score", { profile_id: user.id });
    if (scoreError) throw scoreError;

    return res.redirect("/profile/edit?gh_connected=1");
  } catch {
    // Do not log provider payloads, access tokens, or raw error objects.
    console.error("GitHub callback failed.");
    return res.redirect("/profile/edit?error=gh_connection_failed");
  }
}
