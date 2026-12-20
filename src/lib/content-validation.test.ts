import { describe, expect, it } from "vitest";
import {
  isAllowedMediaUrl,
  isConfiguredCloudinaryImageUrl,
  isValidWebsiteUrl,
  normalizeArtistHandle,
  normalizePostTags,
} from "./content-validation";

describe("external artwork video URLs", () => {
  it.each([
    "https://youtube.com/watch?v=abc",
    "https://www.youtube.com/shorts/abc",
    "https://youtu.be/abc",
    "https://www.instagram.com/reel/abc",
  ])("accepts supported HTTPS URL %s", (url) => {
    expect(isAllowedMediaUrl(url)).toBe(true);
  });

  it.each([
    "http://youtube.com/watch?v=abc",
    "https://youtube.com.example.org/watch?v=abc",
    "https://example.com/?next=youtube.com",
    "https://youtube.com@evil.example/watch?v=abc",
    "not a URL",
  ])("rejects unsupported or misleading URL %s", (url) => {
    expect(isAllowedMediaUrl(url)).toBe(false);
  });
});

describe("Cloudinary image URLs", () => {
  it("accepts only HTTPS image URLs from the configured Cloudinary account", () => {
    expect(
      isConfiguredCloudinaryImageUrl(
        "https://res.cloudinary.com/atelier/image/upload/v1/artwork.jpg",
        "atelier",
      ),
    ).toBe(true);
    expect(
      isConfiguredCloudinaryImageUrl(
        "https://res.cloudinary.com/other/image/upload/artwork.jpg",
        "atelier",
      ),
    ).toBe(false);
    expect(
      isConfiguredCloudinaryImageUrl(
        "http://res.cloudinary.com/atelier/image/upload/artwork.jpg",
        "atelier",
      ),
    ).toBe(false);
    expect(
      isConfiguredCloudinaryImageUrl(
        "https://res.cloudinary.com/atelier/video/upload/artwork.jpg",
        "atelier",
      ),
    ).toBe(false);
    expect(
      isConfiguredCloudinaryImageUrl(
        "https://res.cloudinary.com/atelier/image/upload/",
        "atelier",
      ),
    ).toBe(false);
    expect(
      isConfiguredCloudinaryImageUrl(
        "https://res.cloudinary.com/atelier/image/upload/artwork.jpg",
        undefined,
      ),
    ).toBe(false);
  });
});

describe("post tags", () => {
  it("normalizes tags and enforces the per-tag and per-post limits", () => {
    const longTag = "a".repeat(45);
    expect(
      normalizePostTags([
        "  #watercolor ",
        "#",
        42,
        longTag,
        "second",
        "third",
        "fourth",
        "fifth",
        "sixth",
        "seventh",
        "eighth",
        "ninth",
      ]),
    ).toEqual([
      "watercolor",
      "a".repeat(40),
      "second",
      "third",
      "fourth",
      "fifth",
      "sixth",
      "seventh",
    ]);
  });

  it("returns no tags for a non-array input", () => {
    expect(normalizePostTags("painting")).toEqual([]);
  });

  it("formats searchable hashtags and removes duplicate tags", () => {
    expect(
      normalizePostTags([" #Digital Art ", "digital-art", "#Character Design!"]),
    ).toEqual(["digital-art", "character-design"]);
  });
});

describe("artist profile input", () => {
  it("normalizes valid handles and rejects handles outside the supported format", () => {
    expect(normalizeArtistHandle(" @Jane_Doe-1 ")).toBe("jane_doe-1");
    expect(normalizeArtistHandle("ab")).toBeNull();
    expect(normalizeArtistHandle("bad handle")).toBeNull();
    expect(normalizeArtistHandle("a".repeat(25))).toBeNull();
    expect(normalizeArtistHandle(null)).toBeNull();
  });

  it("allows an empty optional website and only valid HTTP(S) URLs", () => {
    expect(isValidWebsiteUrl("")).toBe(true);
    expect(isValidWebsiteUrl("https://artist.example/portfolio")).toBe(true);
    expect(isValidWebsiteUrl("javascript:alert(1)")).toBe(false);
    expect(isValidWebsiteUrl("not a URL")).toBe(false);
  });
});
