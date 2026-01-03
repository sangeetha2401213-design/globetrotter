// Initialize map for destination planner
let map, userMarker;

function initMap() {
  const mapElement = document.getElementById("map");
  if (!mapElement) return;

  map = L.map("map").setView([28.6139, 77.2090], 5);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(map);

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(function (position) {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const latlng = new L.LatLng(lat, lng);
      map.setView(latlng, 10);
      userMarker = L.marker(latlng).addTo(map).bindPopup("Your current location").openPopup();
      const startInput = document.getElementById("start_location");
      if (startInput && !startInput.value) {
        startInput.value = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      }
    });
  }
}

// Second map for budget planner
function initBudgetMap() {
  const mapElement = document.getElementById("map-budget");
  if (!mapElement) return;

  const budgetMap = L.map("map-budget").setView([22.9734, 78.6569], 5);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(budgetMap);

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(function (position) {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      budgetMap.setView([lat, lng], 8);
      L.marker([lat, lng]).addTo(budgetMap).bindPopup("Your location");
      const startInput = document.getElementById("budget_start_location");
      if (startInput && !startInput.value) {
        startInput.value = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      }
    });
  }
}

document.addEventListener("DOMContentLoaded", function () {
  initMap();
  initBudgetMap();
});
