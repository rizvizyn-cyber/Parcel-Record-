export interface SaveBlobOptions {
  blob: Blob;
  filename: string;
  mimeType: string;
  title?: string;
}

export function isAndroidWebViewEnv(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const win = window as unknown as {
    Capacitor?: unknown;
    cordova?: unknown;
    ReactNativeWebView?: unknown;
    Android?: unknown;
  };
  const hasNativeBridge = Boolean(
    win.Capacitor || win.cordova || win.ReactNativeWebView || win.Android,
  );
  const isAndroidWV = /\bAndroid\b/i.test(ua) && (/;\s*wv\b/i.test(ua) || /\bVersion\/\d+\.\d+/i.test(ua));
  const isLocalContainerScheme =
    window.location.protocol === 'file:' ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'ionic:';

  return hasNativeBridge || isAndroidWV || isLocalContainerScheme;
}

function triggerDataUrlDownload(blob: Blob, filename: string): void {
  const reader = new FileReader();
  reader.onloadend = () => {
    if (typeof reader.result !== 'string') return;
    const link = document.createElement('a');
    link.href = reader.result;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  reader.readAsDataURL(blob);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function saveBlobSafe({ blob, filename, mimeType, title }: SaveBlobOptions): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // Inside Android WebView / APK containers, blob: URLs often fail in DownloadManager.
  // Synchronously invoke Android Web Share sheet when supported (keeping user activation),
  // falling back to a base64 data: URI download if Web Share is unavailable.
  if (isAndroidWebViewEnv()) {
    try {
      const file = new File([blob], filename, { type: mimeType });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        void navigator
          .share({
            files: [file],
            title: title || filename,
          })
          .catch((err: unknown) => {
            const name = err instanceof Error ? err.name : '';
            if (name !== 'AbortError') {
              triggerDataUrlDownload(blob, filename);
            }
          });
        return;
      }
    } catch {
      // Fallback to data URI download below
    }

    triggerDataUrlDownload(blob, filename);
    return;
  }

  triggerBlobDownload(blob, filename);
}
