(function () {
  const params = new URLSearchParams(window.location.search);
  const shareId = params.get("id");

  function compressImage(file, maxWidth = 900, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function dataUrlToFile(dataUrl, filename = "shared-portrait.jpg") {
    const arr = dataUrl.split(",");
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
  }

  function findFileInput() {
    return document.querySelector('input[type="file"]');
  }

  function triggerFileInputWithDataUrl(dataUrl) {
    const input = findFileInput();
    if (!input) return false;
    const file = dataUrlToFile(dataUrl);
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function ensureShareBox() {
    let box = document.getElementById("ascii-share-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "ascii-share-box";
      box.style.cssText =
        "margin:14px auto;padding:12px 14px;max-width:460px;border-radius:10px;background:#14141c;color:#fff;font-family:system-ui,sans-serif;border:1px solid #2e2e42;text-align:center;";
      document.body.appendChild(box);
    }
    return box;
  }

  // Jab koi shareable link (?id=...) kisi bhi browser mein kholta hai
  if (shareId) {
    window.addEventListener("DOMContentLoaded", async () => {
      const box = ensureShareBox();
      box.innerHTML = `<p style="margin:0;">Loading 30-day shared ASCII portrait...</p>`;

      try {
        const res = await fetch(`/api/view/${encodeURIComponent(shareId)}`);
        const data = await res.json();

        if (!res.ok) {
          box.innerHTML = `<p style="margin:0;color:#ff6b6b;">${data.error || "Link expired or invalid."}</p>`;
          return;
        }

        setTimeout(() => {
          const ok = triggerFileInputWithDataUrl(data.imageData);
          if (ok) {
            box.style.display = "none";
          } else {
            box.innerHTML = `<p style="margin:0;color:#ffd166;">Image loaded, but file input not found.</p>`;
          }
        }, 250);
      } catch (err) {
        box.innerHTML = `<p style="margin:0;color:#ff6b6b;">Network error while loading portrait.</p>`;
      }
    });
    return;
  }

  // Normal upload mode: photo choose karte hi 30-day link generate karna
  window.addEventListener("DOMContentLoaded", () => {
    const input = findFileInput();
    if (!input) return;

    input.addEventListener(
      "change",
      async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (file.name === "shared-portrait.jpg") return;

        const box = ensureShareBox();
        box.style.display = "block";
        box.innerHTML = `<p style="margin:0;">Generating 30-day shareable link...</p>`;

        try {
          const compressedDataUrl = await compressImage(file);
          const res = await fetch("/api/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageData: compressedDataUrl })
          });
          const data = await res.json();

          if (!res.ok) {
            box.innerHTML = `<p style="margin:0;color:#ff6b6b;">${data.error || "Could not create link."}</p>`;
            return;
          }

          box.innerHTML = `
            <div style="font-size:13px;opacity:0.85;margin-bottom:8px;">Valid for 30 days (any browser):</div>
            <input id="share-link-input" type="text" readonly value="${data.url}"
              style="width:100%;padding:8px;border-radius:6px;border:1px solid #3a3a52;background:#0b0b10;color:#fff;margin-bottom:8px;box-sizing:border-box;" />
            <div style="display:flex;gap:8px;justify-content:center;">
              <button id="copy-share-link-btn" type="button"
                style="padding:7px 14px;border:none;border-radius:6px;background:#7c3aed;color:#fff;cursor:pointer;">Copy Link</button>
              <a href="${data.url}" target="_blank"
                style="padding:7px 14px;border-radius:6px;background:#232333;color:#fff;text-decoration:none;">Open Link</a>
            </div>
          `;

          const copyBtn = document.getElementById("copy-share-link-btn");
          const linkInput = document.getElementById("share-link-input");
          copyBtn.addEventListener("click", () => {
            linkInput.select();
            navigator.clipboard?.writeText(data.url);
            copyBtn.textContent = "Copied!";
            setTimeout(() => (copyBtn.textContent = "Copy Link"), 1500);
          });
        } catch (err) {
          box.innerHTML = `<p style="margin:0;color:#ff6b6b;">Failed to generate share link.</p>`;
        }
      },
      true
    );
  });
})();
