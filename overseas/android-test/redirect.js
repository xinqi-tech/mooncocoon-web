(function () {
  "use strict";

  const status = document.getElementById("status");
  const download = document.getElementById("download");

  fetch("target.json?t=" + Date.now(), { cache: "no-store" })
    .then(function (response) {
      if (!response.ok) throw new Error("Target unavailable");
      return response.json();
    })
    .then(function (config) {
      const target = new URL(config.url);
      if (target.protocol !== "https:" || target.hostname !== "play.google.com" ||
          !target.pathname.startsWith("/apps/")) {
        throw new Error("Invalid Google Play link");
      }
      download.href = target.href;
      download.hidden = false;
      status.textContent = "If Google Play does not open automatically, tap below.";
      window.location.replace(target.href);
    })
    .catch(function () {
      status.textContent = "The test download is being updated. Please try again shortly.";
    });
})();
