import type { SelectedWallPhoto } from "./wallPhoto";

const allowedPhotoName = /\.(heic|heif|jpe?g|png|webp)$/i;

export function selectWallPhoto(
  signal: AbortSignal,
): Promise<SelectedWallPhoto | null> {
  if (signal.aborted) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept =
      ".heic,.heif,.jpg,.jpeg,.png,.webp,image/heic,image/heif,image/jpeg,image/png,image/webp";
    input.hidden = true;

    function cleanup() {
      signal.removeEventListener("abort", cancel);
      input.removeEventListener("cancel", cancel);
      input.removeEventListener("change", choose);
      input.remove();
    }
    function cancel() {
      cleanup();
      resolve(null);
    }
    function choose() {
      const file = input.files?.[0];
      cleanup();
      if (!file || signal.aborted) return resolve(null);
      // Some browsers and Windows installations leave File.type empty for HEIC.
      // The local analyzer validates and decodes the actual bytes after upload.
      if (!allowedPhotoName.test(file.name)) {
        reject(new Error("Choose a JPEG, PNG, WebP, or HEIC wall photo."));
        return;
      }
      const uri = URL.createObjectURL(file);
      resolve({
        uri,
        name: file.name,
        release: () => URL.revokeObjectURL(uri),
      });
    }

    input.addEventListener("change", choose);
    input.addEventListener("cancel", cancel);
    signal.addEventListener("abort", cancel, { once: true });
    document.body.appendChild(input);
    try {
      input.click();
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
