let allLocations = [];
let selectedPlaces = [];

function fetchLocations() {
  fetch("/api/locations")
    .then(res => res.json())
    .then(data => {
      allLocations = data;
      const dropdown = document.getElementById("places-dropdown");
      if (!dropdown) return;
      dropdown.innerHTML = "";
      data.forEach(loc => {
        const opt = document.createElement("option");
        opt.value = loc.id;
        opt.textContent = `${loc.name} (${loc.city}, ${loc.country})`;
        dropdown.appendChild(opt);
      });
    });
}

// Haversine distance between two lat/lng points
function haversine(lat1, lon1, lat2, lon2) {
  function toRad(v) { return v * Math.PI / 180; }
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

// Simple greedy shortest path: always go next to nearest unvisited
function greedyShortestRoute(points) {
  if (points.length <= 1) return { order: points, distance: 0 };
  let remaining = points.slice();
  let route = [remaining.shift()];
  let totalDist = 0;

  while (remaining.length) {
    const last = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((p, idx) => {
      const d = haversine(last.lat, last.lng, p.lat, p.lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    totalDist += bestDist;
    route.push(remaining.splice(bestIdx, 1)[0]);
  }
  return { order: route, distance: totalDist };
}

function renderSelectedPlaces() {
  const container = document.getElementById("selected-places");
  if (!container) return;
  container.innerHTML = "";
  selectedPlaces.forEach((p, idx) => {
    const chip = document.createElement("div");
    chip.className = "place-chip";
    chip.textContent = p.label;
    const close = document.createElement("span");
    close.textContent = "×";
    close.onclick = () => {
      selectedPlaces.splice(idx, 1);
      renderSelectedPlaces();
    };
    chip.appendChild(close);
    container.appendChild(chip);
  });
}

function setupDestinationPlanner() {
  const form = document.getElementById("destination-form");
  if (!form) return;

  fetchLocations();

  document.getElementById("places-dropdown").addEventListener("change", function () {
    const options = Array.from(this.selectedOptions);
    options.forEach(opt => {
      const existing = selectedPlaces.find(p => p.type === "location" && p.id == opt.value);
      if (!existing) {
        const loc = allLocations.find(l => l.id == opt.value);
        if (loc) {
          selectedPlaces.push({
            type: "location",
            id: loc.id,
            lat: parseFloat(loc.latitude),
            lng: parseFloat(loc.longitude),
            label: loc.name
          });
        }
      }
    });
    renderSelectedPlaces();
  });

  document.getElementById("add_custom_place").addEventListener("click", function () {
    const input = document.getElementById("custom_place_input");
    if (input.value.trim() !== "") {
      selectedPlaces.push({
        type: "custom",
        custom_name: input.value.trim(),
        lat: null,
        lng: null,
        label: input.value.trim()
      });
      input.value = "";
      renderSelectedPlaces();
    }
  });

  document.getElementById("calculate_trip").addEventListener("click", function () {
    const formData = new FormData(form);
    const days = parseInt(formData.get("days"));

    if (selectedPlaces.length === 0) {
      alert("Please select at least one place.");
      return;
    }

    // Use only places with coordinates for distance; others ignored for distance
    const points = selectedPlaces
      .filter(p => p.lat && p.lng)
      .map(p => ({ lat: p.lat, lng: p.lng }));

    const result = greedyShortestRoute(points);
    const totalDistance = result.distance.toFixed(2);

    const avgTravelCostPerKm = 8;     // approx ₹ per km (local bus/rail)
    const avgFoodPerDay = 800;        // ₹ per day
    const avgStayPerDay = 2000;       // ₹ per day

    const travelCost = (result.distance * avgTravelCostPerKm);
    const foodCost = days * avgFoodPerDay;
    const accommodationCost = days * avgStayPerDay;
    const totalBudget = travelCost + foodCost + accommodationCost;

    const summary = document.getElementById("trip-summary");
    summary.innerHTML = `
      <h3>Trip Estimate</h3>
      <p>Total distance: <strong>${totalDistance} km</strong></p>
      <p>Travel cost: ₹${travelCost.toFixed(0)}</p>
      <p>Food cost: ₹${foodCost.toFixed(0)}</p>
      <p>Accommodation cost: ₹${accommodationCost.toFixed(0)}</p>
      <p>Total estimated budget: <strong>₹${totalBudget.toFixed(0)}</strong></p>
    `;
    summary.classList.remove("hidden");
    document.getElementById("save_trip").disabled = false;

    summary.dataset.distance = totalDistance;
    summary.dataset.travelCost = travelCost;
    summary.dataset.foodCost = foodCost;
    summary.dataset.accommodationCost = accommodationCost;
  });

  document.getElementById("save_trip").addEventListener("click", function () {
    const formData = new FormData(form);
    const summary = document.getElementById("trip-summary");

    const payload = {
      trip_name: formData.get("trip_name"),
      start_location: formData.get("start_location"),
      destination: formData.get("destination"),
      trip_date: formData.get("trip_date"),
      days: parseInt(formData.get("days")),
      total_distance: parseFloat(summary.dataset.distance),
      travel_cost: parseFloat(summary.dataset.travelCost),
      food_cost: parseFloat(summary.dataset.foodCost),
      accommodation_cost: parseFloat(summary.dataset.accommodationCost),
      places: selectedPlaces.map(p => ({
        location_id: p.type === "location" ? p.id : null,
        custom_name: p.type === "custom" ? p.custom_name : null
      }))
    };

    fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(res => res.json())
      .then(() => {
        alert("Trip saved successfully!");
        window.location = "/dashboard";
      });
  });
}

function setupBudgetPlanner() {
  const form = document.getElementById("budget-form");
  if (!form) return;

  document.getElementById("suggest_destinations").addEventListener("click", function () {
    const data = {
      start_location: form.start_location.value,
      budget: parseFloat(form.budget.value),
      days: parseInt(form.days.value)
    };

    fetch("/api/suggest-destinations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
      .then(res => res.json())
      .then(list => {
        const container = document.getElementById("budget-suggestions");
        container.innerHTML = "";
        if (list.length === 0) {
          container.textContent = "No destinations found for this budget.";
          return;
        }
        list.forEach(item => {
          const card = document.createElement("article");
          card.className = "trip-card";
          card.innerHTML = `
            <h3>${item.name}</h3>
            <p>${item.city}, ${item.country}</p>
            <p>Travel: ₹${item.estimated_travel_cost.toFixed(0)}</p>
            <p>Food: ₹${item.estimated_food_cost.toFixed(0)}</p>
            <p>Stay: ₹${item.estimated_accommodation_cost.toFixed(0)}</p>
            <p><strong>Total: ₹${item.estimated_total.toFixed(0)}</strong></p>
          `;
          container.appendChild(card);
        });
      });
  });
}

document.addEventListener("DOMContentLoaded", function () {
  setupDestinationPlanner();
  setupBudgetPlanner();
});
