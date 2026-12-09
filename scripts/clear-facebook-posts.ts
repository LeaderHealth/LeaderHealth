import { readFileSync } from "node:fs";
import { getStorage } from "firebase-admin/storage";
import { affiliateFirestore } from "../lib/affiliate/firebase";
import { loadContentSubmissions } from "../lib/affiliate/post-review";

function loadEnv() {
  const text = readFileSync(".env.local", "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match || process.env[match[1]]) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

const FACEBOOK = new Set(["facebook_post", "facebook_reel", "facebook_video", "facebook_story"]);

loadEnv();

async function main() {
  const posts = await loadContentSubmissions();
  const facebook = posts.filter((post) => (post.format != null && FACEBOOK.has(post.format)) || post.agreementPlatform === "Facebook");
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim() ?? "";
  const bucket = bucketName ? getStorage().bucket(bucketName) : null;
  const db = affiliateFirestore();

  for (const post of facebook) {
    const paths = post.files.map((file) => file.path);
    if (post.filePath && !paths.includes(post.filePath)) paths.push(post.filePath);
    if (bucket) {
      await Promise.all(paths.map((path) => bucket.file(path).delete({ ignoreNotFound: true })));
    }
    await db.collection("deliverablePayments").doc(post.id).delete();
    await db.collection("contentSubmissions").doc(post.id).delete();
    console.log(`${post.id} ${post.format ?? "no format"} ${post.agreementPlatform} ${post.agreementPostType} slot ${post.agreementSlot ?? "-"} ${post.contentStatus}`);
  }

  const left = (await loadContentSubmissions()).filter((post) => (post.format != null && FACEBOOK.has(post.format)) || post.agreementPlatform === "Facebook");
  console.log(`removed ${facebook.length}; facebook remaining ${left.length}`);
}

main();
