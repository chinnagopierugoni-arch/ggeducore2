export const API_BASE = "https://ggeducore2.onrender.com/api/v1";

export function getPortalToken(portal: string): string {
  try {
    return localStorage.getItem(`gg_educore_token_${portal}`) || "";
  } catch {
    return "";
  }
}

export async function portalFetch<T = any>(
  portal: string,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getPortalToken(portal);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include"
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function readFileAsBase64(file: File): Promise<{ fileName: string; mime: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        data: String(reader.result || "")
      });
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function triggerDataDownload(fileName: string, dataUrlOrText: string, fallbackMime = "application/octet-stream") {
  const link = document.createElement("a");
  link.href = dataUrlOrText.startsWith("data:")
    ? dataUrlOrText
    : `data:${fallbackMime};charset=utf-8,${encodeURIComponent(dataUrlOrText)}`;
  link.download = fileName || "download";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
