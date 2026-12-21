"use server";

import { redirect } from "next/navigation";
import { refreshSavedPage } from "@/lib/affiliate/refresh";
import { currentAffiliate } from "@/app/affiliates/current";
import { revokeMetaPermissions, revokeTikTokToken, revokeYouTubeToken } from "@/lib/affiliate/social-oauth";
import { deleteAdsConnection, deleteSocialConnection, loadConnectionSecrets, type FacebookConnectionSecret, type InstagramConnectionSecret, type SnapchatConnectionSecret, type TikTokConnectionSecret, type YouTubeConnectionSecret } from "@/lib/affiliate/social-store";

export async function disconnectSocialAction(formData: FormData) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const network = formData.get("network");
  if (network !== "facebook" && network !== "instagram" && network !== "tiktok" && network !== "youtube" && network !== "snapchat") redirect("/affiliates/connect?error=social");
  let notice = "disconnected";
  try {
    if (network === "instagram") {
      const secrets = await loadConnectionSecrets(affiliate.code);
      const connection = secrets.find((item): item is InstagramConnectionSecret => item.network === "instagram");
      const revoked = connection ? await revokeMetaPermissions(connection.accessToken) : false;
      if (!revoked) notice = "disconnected-instagram";
    }
    if (network === "tiktok") {
      const secrets = await loadConnectionSecrets(affiliate.code);
      const connection = secrets.find((item): item is TikTokConnectionSecret => item.network === "tiktok");
      const revoked = connection ? await revokeStoredTikTok(connection) : true;
      if (!revoked) notice = "disconnected-tiktok";
    }
    if (network === "youtube") {
      const secrets = await loadConnectionSecrets(affiliate.code);
      const connection = secrets.find((item): item is YouTubeConnectionSecret => item.network === "youtube");
      const revoked = connection ? await revokeStoredYouTube(connection) : true;
      if (!revoked) notice = "disconnected-youtube";
    }
    if (network === "snapchat") {
      const secrets = await loadConnectionSecrets(affiliate.code);
      const connection = secrets.find((item): item is SnapchatConnectionSecret => item.network === "snapchat");
      if (connection) notice = "disconnected-snapchat";
    }
    if (network === "facebook") {
      const secrets = await loadConnectionSecrets(affiliate.code);
      const connection = secrets.find((item): item is FacebookConnectionSecret => item.network === "facebook");
      const userRevoked = connection?.userAccessToken ? await revokeMetaPermissions(connection.userAccessToken) : true;
      const profileRevoked = connection?.profileAccessToken && connection.profileAccessToken !== connection.userAccessToken ? await revokeMetaPermissions(connection.profileAccessToken) : true;
      if (!userRevoked || !profileRevoked) notice = "disconnected-facebook";
    }
    await deleteSocialConnection(affiliate.code, network);
  } catch (error) {
    console.error("[affiliate] social disconnect failed", error instanceof Error ? error.name : "unknown");
    redirect("/affiliates/connect?error=social");
  }
  refreshSavedPage("/affiliates/connect", [`accounts:${affiliate.code}`]);
  redirect(`/affiliates/connect?notice=${notice}`);
}

export async function disconnectAdsAction(formData: FormData) {
  const affiliate = await currentAffiliate();
  if (!affiliate) redirect("/affiliates");
  const network = formData.get("network");
  if (network !== "meta" && network !== "tiktok" && network !== "google") redirect("/affiliates/connect?error=ads");
  try {
    await deleteAdsConnection(affiliate.code, network);
  } catch (error) {
    console.error("[affiliate] ads disconnect failed", error instanceof Error ? error.name : "unknown");
    redirect("/affiliates/connect?error=ads");
  }
  refreshSavedPage("/affiliates/connect", [`accounts:${affiliate.code}`]);
  redirect("/affiliates/connect?notice=ads-disconnected");
}

async function revokeStoredYouTube(connection: YouTubeConnectionSecret) {
  const refresh = connection.refreshToken ? await revokeYouTubeToken(connection.refreshToken) : false;
  if (refresh) return true;
  if (!connection.accessToken || connection.accessToken === connection.refreshToken) return false;
  return revokeYouTubeToken(connection.accessToken);
}

async function revokeStoredTikTok(connection: TikTokConnectionSecret) {
  const access = await revokeTikTokToken(connection.accessToken);
  if (access) return true;
  if (!connection.refreshToken || connection.refreshToken === connection.accessToken) return false;
  return revokeTikTokToken(connection.refreshToken);
}
