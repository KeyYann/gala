document.addEventListener("DOMContentLoaded", () => {
  /* ======= Virtual tour viewer + hotspot setup ======= */

  const vtInput = document.getElementById("virtualTourImages");
  const vtPreview = document.getElementById("virtualTourPreview");
  const vtSortable = document.getElementById("virtualTourSortable");
  const hotspotConfig = document.getElementById("hotspotConfig");
  const fromSelect = document.getElementById("fromImageSelect");
  const toSelect = document.getElementById("toImageSelect");
  const hotspotList = document.getElementById("hotspotList");
  const panoramaWrapper = document.getElementById("panoramaWrapper");
  const panoramaContainerId = "panorama";
  const toggleBtn = document.getElementById("togglePlacementBtn");

  if (!vtInput || !document.getElementById(panoramaContainerId)) {
    // This page does not use the virtual tour module (safe exit)
    return;
  }

  let selectedVirtualTourImages = []; // { file, previewURL, id, name }
  let pannellumViewer = null;
  window.virtualTourHotspots = []; // Global array now fully used
  let placementMode = false;

  const uid = (prefix = "id") =>
    `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  // Toggle placement mode
  toggleBtn?.addEventListener("click", () => {
    placementMode = !placementMode;
    toggleBtn.textContent = placementMode
      ? "Disable Hotspot Placement"
      : "Enable Hotspot Placement";
    toggleBtn.classList.toggle("bg-red-600", placementMode);
    toggleBtn.classList.toggle("bg-blue-600", !placementMode);

    const container = document.getElementById(panoramaContainerId);
    if (container) container.style.cursor = placementMode ? "crosshair" : "grab";
  });

  // Handle file upload (no downscaling, just raw preview)
  vtInput.addEventListener("change", async (e) => {
    selectedVirtualTourImages = [];
    vtSortable.innerHTML = "";
    fromSelect.innerHTML = "";
    toSelect.innerHTML = "";
    hotspotList.innerHTML = "";
    window.virtualTourHotspots = [];

    if (!e.target.files || e.target.files.length === 0) {
      vtPreview.classList.add("hidden");
      hotspotConfig?.classList.add("hidden");
      panoramaWrapper?.classList.add("hidden");
      if (pannellumViewer && typeof pannellumViewer.destroy === "function")
        pannellumViewer.destroy();
      return;
    }

    for (let idx = 0; idx < e.target.files.length; idx++) {
      const file = e.target.files[idx];

      const previewURL = URL.createObjectURL(file);

      selectedVirtualTourImages.push({
        file,             // raw File
        previewURL,       // preview only
        id: uid("img"),
        name: file.name,
      });

      const li = document.createElement("li");
      li.className = "w-24 h-24 border rounded overflow-hidden";
      li.innerHTML = `<img src="${previewURL}" class="w-full h-full object-cover">`;
      vtSortable.appendChild(li);

      fromSelect.add(new Option(file.name, idx));
      toSelect.add(new Option(file.name, idx));

      // Load first image into viewer
      if (idx === 0) {
        panoramaWrapper?.classList.remove("hidden");
        initPanoramaViewer(previewURL, 0);
      }

      vtPreview.classList.remove("hidden");
      if (selectedVirtualTourImages.length > 1) {
        hotspotConfig?.classList.remove("hidden");
      }
    }
  });

  // Change "from" image -> reload viewer
  fromSelect.addEventListener("change", () => {
    const idx = parseInt(fromSelect.value, 10);
    if (isNaN(idx) || !selectedVirtualTourImages[idx]) return;
    panoramaWrapper?.classList.remove("hidden"); 
    initPanoramaViewer(selectedVirtualTourImages[idx].previewURL, idx);
  });

  function initPanoramaViewer(imageDataURL, fromIndex) {
    try {
      if (pannellumViewer && typeof pannellumViewer.destroy === "function") {
        pannellumViewer.destroy();
      } else {
        document.getElementById(panoramaContainerId).innerHTML = "";
      }
    } catch (err) {
      console.warn("Error destroying previous viewer (safe to ignore):", err);
      document.getElementById(panoramaContainerId).innerHTML = "";
    }

    pannellumViewer = pannellum.viewer(panoramaContainerId, {
      type: "equirectangular",
      panorama: imageDataURL,
      autoLoad: true,
      showControls: true,
      hotSpotDebug: false,
    });

    // Render existing hotspots for this "from" image
    window.virtualTourHotspots
      .filter((h) => h.from === fromIndex)
      .forEach((h) => {
        pannellumViewer.addHotSpot({
          id: h.id,
          pitch: h.pitch,
          yaw: h.yaw,
          type: "scene",
          text: selectedVirtualTourImages[h.to]?.name || "",
          sceneId: String(h.to),
        });
      });

    // Handle hotspot placement
    pannellumViewer.on("mouseup", (evt) => {
      if (!placementMode) return;

      const fromIdx = parseInt(fromSelect.value, 10);
      const toIdx = parseInt(toSelect.value, 10);
      if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) {
        alert(
          'Please select different "from" and "to" images before placing a hotspot.'
        );
        return;
      }

      const coords = pannellumViewer.mouseEventToCoords(evt);
      if (!coords || coords.length < 2) return;

      const [pitch, yaw] = coords;

      // Check if hotspot already exists for this from → to pair
      let existingHotspot = window.virtualTourHotspots.find(
        (h) => h.from === fromIdx && h.to === toIdx
      );

      if (existingHotspot) {
        try {
          pannellumViewer.removeHotSpot(existingHotspot.id);
        } catch (e) {}
        existingHotspot.pitch = pitch;
        existingHotspot.yaw = yaw;
        pannellumViewer.addHotSpot({
          id: existingHotspot.id,
          pitch,
          yaw,
          type: "scene",
          text: selectedVirtualTourImages[toIdx]?.name || "",
          sceneId: String(toIdx),
        });

        const row = [...hotspotList.children].find((r) =>
          r.querySelector("span")?.textContent.includes(
            `${selectedVirtualTourImages[fromIdx]?.name} → ${selectedVirtualTourImages[toIdx]?.name}`
          )
        );
        if (row) {
          row.querySelector(".text-xs").textContent = ` (p:${pitch.toFixed(
            1
          )}°, y:${yaw.toFixed(1)}°)`;
        }
      } else {
        const hid = uid("hs");
        const newHot = { id: hid, from: fromIdx, to: toIdx, pitch, yaw };
        window.virtualTourHotspots.push(newHot);
        pannellumViewer.addHotSpot({
          id: hid,
          pitch,
          yaw,
          type: "scene",
          text: selectedVirtualTourImages[toIdx]?.name || "",
          sceneId: String(toIdx),
        });
        addHotspotRow(newHot);
      }
    });
  }

  function addHotspotRow(h) {
    const row = document.createElement("div");
    row.className = "flex items-center gap-2 bg-gray-100 p-2 rounded";
    const text = document.createElement("span");
    text.className = "text-sm";
    text.textContent = `${
      selectedVirtualTourImages[h.from]?.name || "img"
    } → ${selectedVirtualTourImages[h.to]?.name || "img"}`;
    const coordsText = document.createElement("span");
    coordsText.className = "text-xs text-gray-500";
    coordsText.textContent = ` (p:${h.pitch.toFixed(1)}°, y:${h.yaw.toFixed(1)}°)`;
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "ml-auto text-red-600 font-bold";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => {
      row.remove();
      window.virtualTourHotspots = window.virtualTourHotspots.filter(
        (x) => x.id !== h.id
      );
      if (pannellumViewer && typeof pannellumViewer.removeHotSpot === "function") {
        try {
          pannellumViewer.removeHotSpot(h.id);
        } catch (err) {}
      }
    });
    row.appendChild(text);
    row.appendChild(coordsText);
    row.appendChild(delBtn);
    hotspotList.appendChild(row);
  }
});
