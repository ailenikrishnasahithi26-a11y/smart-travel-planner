// ===== GET PLACE =====
const params = new URLSearchParams(window.location.search);
const destination = decodeURIComponent(params.get("place") || "").split(",")[0];

if (!destination) {
  alert("No destination");
}

// ===== GET USER LOCATION =====
navigator.geolocation.getCurrentPosition(success, error);

function error() {
  alert("Location error");
}

async function success(pos) {
  const userLat = pos.coords.latitude;
  const userLng = pos.coords.longitude;

  // ===== GEOCODE DESTINATION =====
  const geoRes = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${destination}`
  );
  const geoData = await geoRes.json();

  if (!geoData.length) {
    alert("Destination not found");
    return;
  }

  const destLat = parseFloat(geoData[0].lat);
  const destLng = parseFloat(geoData[0].lon);

  // ===== MAP =====
  const map = L.map("map").setView([userLat, userLng], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);

  L.marker([userLat, userLng]).addTo(map).bindPopup("You");
  L.marker([destLat, destLng]).addTo(map).bindPopup(destination);

  // ===== ROUTE LINE =====
  const routeRes = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${userLng},${userLat};${destLng},${destLat}?overview=full&geometries=geojson`
  );

  const routeData = await routeRes.json();
  const coords = routeData.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);

  L.polyline(coords, { color: "cyan" }).addTo(map);
  map.fitBounds(coords);

  // ===== IMAGE FUNCTION (FIXED) =====
  async function getImage(place) {
    try {
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(place)}`
      );
      const data = await res.json();

      if (data.thumbnail && data.thumbnail.source) {
        return data.thumbnail.source;
      }

      // fallback
      return `https://source.unsplash.com/400x300/?hotel,${encodeURIComponent(place)}`;
    } catch {
      return `https://source.unsplash.com/400x300/?hotel`;
    }
  }

  // ===== HOTELS =====
  try {
    const query = `
      [out:json][timeout:25];
      (
        node["tourism"="hotel"](around:5000,${destLat},${destLng});
        way["tourism"="hotel"](around:5000,${destLat},${destLng});
        relation["tourism"="hotel"](around:5000,${destLat},${destLng});
      );
      out center;
    `;

    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "data=" + encodeURIComponent(query)
    });

    const data = await res.json();

    let hotels = data.elements
      .filter(h => h.tags && h.tags.name)
      .slice(0, 6);

    if (!hotels.length) {
      document.getElementById("hotelList").innerHTML =
        "❌ No hotels found";
      return;
    }

    // ===== BUILD HOTEL CARDS (FIXED WITH AWAIT) =====
    const hotelHTML = await Promise.all(
      hotels.map(async h => {
        const name = h.tags.name;
        const img = await getImage(name); // ✅ FIXED
        const rating = (Math.random() * 1 + 3.5).toFixed(1);

        return `
          <div style="
            width:250px;
            background:#fff;
            border-radius:14px;
            overflow:hidden;
            box-shadow:0 6px 25px rgba(0,0,0,0.25);
          ">
            
            <img 
              src="${img}" 
              style="width:100%; height:150px; object-fit:cover;"
              onerror="this.src='https://picsum.photos/400/300';"
            >

            <div style="padding:12px;">
              
              <h6 style="
                margin:5px 0;
                font-weight:600;
                color:#111;
                font-size:15px;
              ">
                ${name}
              </h6>

              <div style="color:#666; font-size:14px;">
                ⭐ ${rating}
              </div>

              <div style="margin-top:10px; display:flex; gap:8px;">
                
                <button onclick="openMap('${name}')"
                  style="
                    flex:1;
                    background:#6366f1;
                    color:white;
                    border:none;
                    padding:6px;
                    border-radius:6px;
                    font-size:13px;
                  ">
                  Details
                </button>

                <button onclick="openReviews('${name}')"
                  style="
                    flex:1;
                    background:#10b981;
                    color:white;
                    border:none;
                    padding:6px;
                    border-radius:6px;
                    font-size:13px;
                  ">
                  Reviews
                </button>

              </div>
            </div>
          </div>
        `;
      })
    );

    document.getElementById("hotelList").innerHTML = `
      <div style="
        display:flex;
        gap:15px;
        overflow-x:auto;
        padding-top:10px;
      ">
        ${hotelHTML.join("")}
      </div>
    `;

  } catch (err) {
    console.log(err);
    document.getElementById("hotelList").innerHTML =
      "⚠️ Hotel loading failed";
  }
}

// ===== OPEN GOOGLE MAP =====
function openMap(name) {
  window.open(
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`
  );
}

// ===== OPEN REVIEWS =====
function openReviews(name) {
  window.open(
    `https://www.google.com/search?q=${encodeURIComponent(name + " reviews")}`
  );
}