import assert from "node:assert/strict";
import test from "node:test";
import { assetUrl, preferVisualImage } from "./index.ts";

const native = { uid: "blt1", url: "https://cdn/native.jpg", filename: "native.jpg" };
const atlas = { uid: "am2", url: "https://cdn/atlas.jpg", filename: "atlas.jpg", description: "A rocky slope under a gray sky." };

test("a media group with a Visual Image shows it instead of the native image", () => {
  const story = preferVisualImage({ title: "S", cover: { image: native, visual_image: atlas, alt: "Editor alt" } });
  assert.equal(assetUrl(story.cover.image), "https://cdn/atlas.jpg");
  assert.equal(story.cover.alt, "Editor alt");
});

test("an empty alt text falls back to the asset description", () => {
  const p = preferVisualImage({ image: { image: native, visual_image: atlas, alt: "" } });
  assert.equal(p.image.alt, "A rocky slope under a gray sky.");
});

test("without a Visual Image the native image stays (null, missing or no url)", () => {
  for (const vi of [null, undefined, {}, { uid: "am3" }]) {
    const c = preferVisualImage({ image: { image: native, visual_image: vi } });
    assert.equal(assetUrl(c.image.image), "https://cdn/native.jpg");
  }
});

test("it works inside blocks and galleries, and leaves other assets alone", () => {
  const page = preferVisualImage({
    components: [{ hero: { image: { image: native, visual_image: atlas } } }, { feature: { image: { image: native } } }],
    gallery: [{ image: native, visual_image: atlas }, { image: native }],
    seo: { og_image: native },
  });
  assert.equal(assetUrl(page.components[0].hero.image.image), "https://cdn/atlas.jpg");
  assert.equal(assetUrl(page.components[1].feature.image.image), "https://cdn/native.jpg");
  assert.equal(assetUrl(page.gallery[0].image), "https://cdn/atlas.jpg");
  assert.equal(assetUrl(page.gallery[1].image), "https://cdn/native.jpg");
  assert.equal(assetUrl(page.seo.og_image), "https://cdn/native.jpg");
});

test("home_personalization: a top-level Visual Image replaces hero_image", () => {
  const h = preferVisualImage({ title: "Hiker", hero_image: native, visual_image: atlas, alt: "" });
  assert.equal(assetUrl(h.hero_image), "https://cdn/atlas.jpg");
  assert.equal(h.alt, "A rocky slope under a gray sky.");
  const none = preferVisualImage({ hero_image: native, visual_image: null });
  assert.equal(assetUrl(none.hero_image), "https://cdn/native.jpg");
});
