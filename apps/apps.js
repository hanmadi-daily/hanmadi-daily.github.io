if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js", { scope: "/apps/" }).catch(function () {});
}
