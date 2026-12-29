/** The section "Usage summary" of ST5. */
export const usage = {
  title: "Usage summary",
  about: "Counts only, with no post, draft or name. Luddy sends this to nobody.",
  empty: "No usage yet.",
  damaged: "The usage counts are damaged and cannot be read. Delete them in the list above.",
  previewTitle: "What the file will hold",
  /** After "Copy", for screen readers. */
  previewName: "usage summary",
  /** Luddy hands the file over. Whether it reached the disk is known to Chrome only. */
  saving: "Chrome is saving the file.",
  notSaved: "The file was not saved. Try again.",
  buttons: { preview: "Preview summary", save: "Save file" },
} as const;
