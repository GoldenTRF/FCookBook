# ADR 0015 — Recipe photo storage

Date 2026-12-10. Accepted by the owner on 2026-12-10, with a narrowed scope (see Owner decisions). Implemented on branch `feat/recipe-photos`, unreleased. Verified in isolated PostgreSQL (also in CI) and in focused frontend tests. Applied to the local stack. Browser acceptance with real uploads is pending.

## Context

Recipe cards in the lists and the recipe page show a shared placeholder until photos are supported (issue #43). Supabase and Cloudflare are both on free plans, so image bytes cannot be stored in PostgreSQL. The Cloudflare Worker serves only static assets. Supabase provides Auth, PostgreSQL, RLS and RPC ([ADR 0001](0001-supabase-and-authorization.md)), and the requirements say that the image lifecycle and its RLS need design approval.

Free-plan limits as understood on 2026-12-10. Check them on the providers' pricing pages before relying on them.

- **Supabase Free:** 1 GB of file storage, about 5 GB of egress per month, 50 MB maximum upload. Server-side image transformations are only available on paid plans.
- **Cloudflare R2 Free:** 10 GB of storage and free egress. Using it requires a payment method on the account and a Worker that verifies Supabase JWTs and handles upload and delete.

## Owner decisions (2026-12-10)

1. **Supabase Storage**, not R2. It reuses the existing Auth and RLS model and needs no new infrastructure. The database stores only object paths, so a later move to R2 stays possible.
2. **Private bucket.** Only approved users see photos, the same rule as for recipes. Images are served through short-lived signed URLs.
3. **One photo per recipe.** The thumbnail is shown on the recipe cards in "Все рецепты" and "Мои рецепты" in place of the placeholder, and the full image on the recipe page (amendment below).
4. **Two path columns**, `image_thumb_path` and `image_full_path`, each holding a complete object name.
5. **A minimal UI.** There is no Figma design. The create/edit form gets a simple photo field (choose, replace, remove), and the cards show the thumbnail. The UI will be redesigned later, so there is no UI specification and it does not need polish.
6. **No default image.** The migration leaves both columns empty, and new recipes have no photo until one is uploaded. A card shows the 0.5.0 photo placeholder (a `--muted` area with the `utensils` icon, no image file; `docs/ui-specs/recipe-card-0-5-0.md` UI-005, issue #138) when a recipe has no photo, or when signing or loading the image fails. The earlier `src/assets/recipe-placeholder.jpg` with its «Placeholder» overlay was removed in #138.

## Design

### Storage and data

- A private bucket `recipe-images`, created in a migration so that every environment gets it through the normal migration chain ([ADR 0010](0010-supabase-environments-and-migrations.md)). Upload limit: 2 MB per file. Allowed MIME types: `image/webp` and `image/jpeg`.
- Object names: `{recipe_id}/{random_uuid}/thumb.{ext}` and `{recipe_id}/{random_uuid}/full.{ext}`, where `ext` is `webp`, or `jpg` when the browser cannot encode WebP. Each upload gets a new UUID, and files are never overwritten.
- `recipes.image_thumb_path` and `recipes.image_full_path` are nullable text columns. A check constraint requires that both are null or both are set. They are null for every existing recipe after the migration.

### Client-side processing

No new dependency is needed.

- The browser decodes the chosen file with `createImageBitmap(file, { imageOrientation: 'from-image' })` and encodes it on a canvas with `toBlob`:
  - **Full image:** at most 1600 px on the long side, WebP, quality about 0.8.
  - **Thumbnail:** at most 480 px on the long side, WebP, quality about 0.75.
- If the browser cannot encode WebP, both files are JPEG.
- Re-encoding removes EXIF metadata, including GPS location.
- Accepted input: JPEG, PNG and WebP. iOS converts HEIC photos to JPEG when they are picked this way. The source file may be at most 15 MB.
- An unsupported, oversized or undecodable file is rejected before anything is saved, with a Russian error message.
- Expected size per recipe: about 150–250 KB for the full image plus 25–40 KB for the thumbnail. On the free quota that is roughly 4,000 recipes in 1 GB, or about 150,000 thumbnail views in 5 GB of monthly egress. These are estimates, not measurements.

### Authorization

The database enforces authorization. The UI only controls what is shown.

- A new helper `can_edit_recipe(recipe_id)` returns true for the recipe's creator and for an approved administrator, under the issue #11 rule. It is `SECURITY DEFINER`, uses an empty `search_path` and is the single edit check for this feature. Existing RPCs keep their own inline checks. Moving them to the helper is a separate refactoring.
- Policies on `storage.objects`, limited to `bucket_id = 'recipe-images'`. A malformed first folder (not a UUID) is denied; it must not raise an error.

  | Operation | Allowed when |
  | --- | --- |
  | `SELECT` | `is_approved()` |
  | `INSERT` | `can_edit_recipe` for the first folder of the object name |
  | `DELETE` | `can_edit_recipe` for the first folder, or the caller is approved and no recipe with that id exists any more. The second case lets the client remove the files of a recipe it has just deleted. |
  | `UPDATE` | No policy, so updates are denied. |

- A new RPC `set_recipe_image(p_recipe_id uuid, p_thumb_path text, p_full_path text)`. It:
  - requires `can_edit_recipe`;
  - requires both paths to be set or both to be null;
  - requires each set path to lie under `{p_recipe_id}/` and to exist in the bucket;
  - accepts `NULL, NULL` to remove the photo;
  - returns the previous paths so the client can remove those files.
- `save_recipe` and `delete_recipe` keep their signatures. `get_recipe` and the list reads return both path columns.

### Flows

These live in the service layer.

- **Create or edit with a new photo:**
  1. Process the file in the browser. A failure here stops the save with no side effects.
  2. `save_recipe`.
  3. Upload the thumbnail and the full image.
  4. `set_recipe_image`.
  5. Re-read the recipe.
  6. Remove the previous files, as best effort.

  If step 3 or 4 fails, the recipe stays saved with its previous photo. The service raises a separate error type that carries the recipe id, in the same way as `RecipeSavedReadError`, and removes the files it uploaded, as best effort. The form then reports that the recipe was saved but the photo was not.
- **Remove a photo:** after `save_recipe`, call `set_recipe_image(id, NULL, NULL)`, then remove the files as best effort.
- **Delete a recipe:** `delete_recipe`, then remove the files as best effort. The paths come from the recipe the page already holds, so no extra read is needed.
- **Display:**
  - The list read signs the thumbnails of every loaded recipe with one `createSignedUrls` call, in chunks if needed. The URLs are valid for about one hour.
  - The service caches signed URLs in memory by path until shortly before they expire. A list reload after a save does not sign the same paths again, and the browser can reuse its cached image.
  - If signing fails, the list still loads and the cards fall back to the placeholder.
  - The form may show the current thumbnail from the same cache.

## Consequences

- No new infrastructure, dependency or secret. Auth and RLS remain the only security boundary.
- Signed URLs change between sessions, so the browser cache is reused only within a URL's validity period. Thumbnails are small, so the extra egress is acceptable within the free quota.
- Server-side resizing is not available on the free plan, so image quality depends on processing in the browser. This needs tests with real phone photos, including JPEG files converted from HEIC on iOS.
- Files can be orphaned when a tab closes between upload and `set_recipe_image`, or when a best-effort removal fails. Cleanup (an admin sweep or an Edge Function) is deferred and tracked as TD-15.
- Free-plan storage and egress are the scaling limits, tracked as TD-16. Moving to R2 later means copying objects and changing only the service layer.
- Supabase free projects pause after a period of inactivity. This already applies to the whole app and does not change with this decision.

## Amendment 2026-12-10 (owner review of the minimal UI)

- The photo field is first in the form, before the title, and centered. This deliberately departs from the tab order in frozen UI-029 (`docs/ui-specs/create-dish-v2.md`): keyboard order now begins with the photo button, then the title. Initial focus when the form opens stays on the title, as UI-029 requires.
- The recipe page shows the full image, signed with the same cache and re-signed once on a load error.
  - **Placement (second owner review, same day; replaces separate desktop and mobile placements):** one image for every width, inside the page block as a card with 5 px rounding and the block's standard padding, after the "Назад"/menu row and before the title, with a 26 px gap above the title; the recipe title is centred. The whole image is shown, never cropped, at its own proportions within limits: the frame's aspect ratio is clamped to 3:4 (tall) .. 2:1 (wide), and beyond those limits the image is letterboxed on the muted background. Maximum frame height is `min(60svh, 480px)` on phones and `min(70svh, 560px)` from `sm`; a frame that would be taller narrows and stays centred. Before the image loads the frame is 4:3. Card thumbnails are unchanged.
  - **No photo, or a failed load:** no image block on the page.

## Amendment 2026-12-24 (recipe page 0.5.0, issue #147)

Replaces the placement and "no photo" bullets of the 2026-12-10 amendment for the recipe page, following the owner-accepted Figma design (section «05 · Страница рецепта») and the frozen spec `docs/ui-specs/recipe-page-0-5-0.md` UI-010, UI-011.

- **Frame:** a fixed 4:3 frame with the standard radius (14 px), 720 px wide and centred on desktop, the full column width on phones and tablets. The image is still shown whole and never cropped; beyond 4:3 it is letterboxed on the muted background. The clamping to 3:4 .. 2:1 and the height limits are retired. The image `alt` is the recipe title.
- **No photo, or a failed load after the one re-sign:** the same frame shows the card's photo placeholder (muted fill, `utensils` icon hidden from assistive technology) instead of no image block.
- Storage, signing, caching and the single re-sign on a load error are unchanged.

## Out of scope now

- A designed photo UI with cropping, drag and drop or upload progress.
- Automatic cleanup of orphaned files (TD-15).
