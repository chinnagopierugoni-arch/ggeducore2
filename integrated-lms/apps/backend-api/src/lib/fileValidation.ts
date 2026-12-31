const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".txt",
  ".md",
  ".csv",
  ".zip",
  ".py",
  ".js",
  ".ts",
  ".java",
  ".c",
  ".cpp",
  ".png",
  ".jpg",
  ".jpeg"
]);

const MAX_BYTES = 2.5 * 1024 * 1024; // ~2.5MB raw payload limit

export function validateAttachmentPayload(fileName?: string | null, fileData?: string | null): string | null {
  if (!fileName && !fileData) return null;
  if (!fileName || fileName.length > 180) {
    return "Invalid file name.";
  }

  const dotIdx = fileName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : "";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return `Unsupported file type (${ext || "unknown"}). Allowed: PDF, DOC, DOCX, PPT, PPTX, TXT, ZIP, code files, PNG/JPG.`;
  }

  if (fileData) {
    const approxBytes = Buffer.byteLength(fileData, "utf8");
    if (approxBytes > MAX_BYTES * 1.4) {
      return "Uploaded file exceeds 2.5 MB limit.";
    }
  }

  return null;
}
