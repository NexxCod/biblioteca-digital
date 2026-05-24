const PREVIEWABLE_TYPES = new Set([
  "pdf",
  "image",
  "video",
  "video_link",
]);

export const isPreviewable = (file) => {
  if (!file) return false;
  return PREVIEWABLE_TYPES.has(file.fileType);
};
