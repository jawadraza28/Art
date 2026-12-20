const externalMediaHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "instagram.com",
  "www.instagram.com",
]);

export function isAllowedMediaUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      externalMediaHosts.has(url.hostname)
    );
  } catch {
    return false;
  }
}

export function isConfiguredCloudinaryImageUrl(
  value: string,
  cloudName: string | undefined,
) {
  if (!cloudName || !/^[a-zA-Z0-9_-]+$/.test(cloudName)) return false;

  try {
    const url = new URL(value);
    const path = url.pathname.split("/");
    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com" &&
      !url.username &&
      !url.password &&
      path[1] === cloudName &&
      path[2] === "image" &&
      path[3] === "upload" &&
      Boolean(path[4])
    );
  } catch {
    return false;
  }
}

export function normalizePostTags(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .filter((tag): tag is string => typeof tag === "string")
        .map((tag) =>
          tag
            .trim()
            .replace(/^#+/, "")
            .toLowerCase()
            .replace(/\s+/g, "-")
            .replace(/[^\p{L}\p{N}_-]/gu, "")
            .slice(0, 40),
        )
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

export function normalizeArtistHandle(value: unknown) {
  const handle =
    typeof value === "string"
      ? value.trim().toLowerCase().replace(/^@/, "")
      : "";
  return /^[a-z0-9][a-z0-9_-]{2,23}$/.test(handle) ? handle : null;
}

export function isValidWebsiteUrl(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
