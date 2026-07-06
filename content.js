(async function () {
  const CAT_API = "https://api.thecatapi.com/v1/images/search?limit=1";
  const cache = [];
  const replaced = new WeakSet();

  async function fetchCats(count = 8) {
    try {
      const response = await fetch(`https://api.thecatapi.com/v1/images/search?limit=${count}`);
      if (!response.ok) return [];
      const data = await response.json();
      return data.map(item => item.url).filter(Boolean);
    } catch {
      return [];
    }
  }

  async function fillCache() {
    if (cache.length >= 3) return;
    const cats = await fetchCats(8);
    cache.push(...cats);
  }

  async function getCatUrl() {
    if (cache.length === 0) {
      await fillCache();
    }
    return cache.shift() || null;
  }

  function isReplaceableImage(img) {
    if (!img || !img.src) return false;
    const src = img.src.toLowerCase();
    return !src.startsWith("data:") && !src.startsWith("chrome-extension://");
  }

  async function replaceImage(img) {
    if (!isReplaceableImage(img) || replaced.has(img)) return;

    const catUrl = await getCatUrl();
    if (!catUrl) return;

    img.dataset.originalSrc = img.src;
    img.src = catUrl;
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    replaced.add(img);
  }

  async function replaceBackgrounds(root = document) {
    const elements = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const el of elements) {
      const bg = getComputedStyle(el).backgroundImage;
      if (bg && bg !== "none" && bg.includes("url(") && !el.dataset.originalBg) {
        const catUrl = await getCatUrl();
        if (!catUrl) continue;

        el.dataset.originalBg = bg;
        el.style.setProperty("background-image", `url("${catUrl}")`, "important");
        el.style.setProperty("background-size", "cover", "important");
        el.style.setProperty("background-position", "center center", "important");
      }
    }
  }

  async function replaceAllImages(root = document) {
    const images = root.querySelectorAll ? root.querySelectorAll("img") : [];
    for (const img of images) {
      await replaceImage(img);
    }
  }

  function watchDom() {
    const observer = new MutationObserver(async (mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          for (const node of mutation.addedNodes) {
            if (node.nodeType !== Node.ELEMENT_NODE) continue;

            if (node.tagName === "IMG") {
              await replaceImage(node);
            } else {
              await replaceAllImages(node);
              await replaceBackgrounds(node);
            }
          }
        }

        if (
          mutation.type === "attributes" &&
          mutation.target.tagName === "IMG" &&
          (mutation.attributeName === "src" || mutation.attributeName === "srcset")
        ) {
          replaced.delete(mutation.target);
          await replaceImage(mutation.target);
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "srcset"]
    });
  }

  await fillCache();
  await replaceAllImages();
  await replaceBackgrounds();
  watchDom();

  setInterval(async () => {
    if (cache.length < 3) {
      await fillCache();
    }
  }, 5000);
})();