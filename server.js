import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import csv from "csv-parser";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

/* =========================
   🚀 AI TRIP GENERATOR (UPDATED)
========================= */
app.post("/generate", async (req, res) => {
  try {
    const { destination, days, budget } = req.body;

    const prompt = `
You are a STRICT travel planner.

Generate EXACTLY ${days} day itinerary for ${destination} within total budget ₹${budget}.

RULES:
- ONLY REAL TOURIST PLACES
- NO generic words like Explore/Relax
- Budget must be distributed smartly across days
- Choose places, food, and activities suitable for given budget

Each place must include:
1. Place name
2. 1-line description (why famous)
3. Time
4. Entry fee

IMPORTANT:
- Also suggest nearby restaurants:
  - Breakfast near Morning place (budget friendly)
  - Lunch near Afternoon place
  - Dinner near Evening place

FORMAT STRICT:

Day 1:

Morning:
- Place Name - Description (Time: XX AM - XX AM, Entry Fee: ₹XX)

Breakfast:
- Restaurant Name - Short description

Afternoon:
- Place Name - Description (Time: XX PM - XX PM, Entry Fee: ₹XX)

Lunch:
- Restaurant Name - Short description

Evening:
- Place Name - Description (Time: XX PM - XX PM, Entry Fee: ₹XX)

Dinner:
- Restaurant Name - Short description

Repeat for ${days} days.

NO EXTRA TEXT.
`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4
      })
    });

    const data = await response.json();
    let plan = data?.choices?.[0]?.message?.content || "";

    // ===== CLEAN RESPONSE =====
    plan = plan
      .replace(/\*\*/g, "")
      .replace(/•/g, "")
      .trim();

    // ===== FALLBACK IF AI FAILS =====
    if (!plan.includes("Day 1")) {
      plan = `
Day 1:

Morning:
- Charminar - Iconic monument of Hyderabad (Time: 9 AM - 11 AM, Entry Fee: ₹50)

Breakfast:
- Nimrah Cafe - Famous Irani chai spot

Afternoon:
- Golconda Fort - Historic fort with panoramic views (Time: 1 PM - 3 PM, Entry Fee: ₹25)

Lunch:
- Shah Ghouse - Popular for biryani

Evening:
- Hussain Sagar Lake - Scenic lake with Buddha statue (Time: 5 PM - 7 PM, Entry Fee: ₹0)

Dinner:
- Paradise Restaurant - Famous Hyderabadi biryani
`;
    }

    res.json({ plan });

  } catch (err) {
    console.log("❌ AI ERROR:", err);

    res.json({
      plan: `
Day 1:

Morning:
- Charminar - Iconic monument (Time: 9 AM - 11 AM, Entry Fee: ₹50)

Breakfast:
- Nimrah Cafe - Local breakfast spot

Afternoon:
- Golconda Fort - Historic site (Time: 1 PM - 3 PM, Entry Fee: ₹25)

Lunch:
- Local Restaurant - Affordable meals

Evening:
- Hussain Sagar - Sunset point (Time: 5 PM - 7 PM, Entry Fee: ₹0)

Dinner:
- Paradise - Famous biryani
`
    });
  }
});

/* =========================
   🚌 GTFS DATA (UNCHANGED)
========================= */
let stops = [];
let stopTimes = [];
let trips = [];
let routes = [];

function loadCSV(path, arr, name) {
  fs.createReadStream(path)
    .pipe(csv())
    .on("data", row => arr.push(row))
    .on("end", () => console.log(`✅ Loaded ${name}: ${arr.length}`));
}

loadCSV("./gtfs/stops.txt", stops, "Stops");
loadCSV("./gtfs/stop_times.txt", stopTimes, "StopTimes");
loadCSV("./gtfs/trips.txt", trips, "Trips");
loadCSV("./gtfs/routes.txt", routes, "Routes");

/* =========================
   🔍 NEAREST STOP
========================= */
function getNearestStop(lat, lon) {
  if (!stops.length) return null;

  return stops
    .map(s => ({
      ...s,
      dist: Math.sqrt(
        Math.pow(parseFloat(s.stop_lat) - lat, 2) +
        Math.pow(parseFloat(s.stop_lon) - lon, 2)
      )
    }))
    .sort((a, b) => a.dist - b.dist)[0];
}

/* =========================
   🚌 BUS ROUTE API
========================= */
app.post("/bus-route", (req, res) => {
  try {
    const { userLat, userLng, destLat, destLng } = req.body;

    const startStop = getNearestStop(userLat, userLng);
    const endStop = getNearestStop(destLat, destLng);

    if (!startStop || !endStop) {
      return res.json({ stops: [] });
    }

    const startTrips = stopTimes
      .filter(st => st.stop_id === startStop.stop_id)
      .map(st => st.trip_id);

    const endTrips = stopTimes
      .filter(st => st.stop_id === endStop.stop_id)
      .map(st => st.trip_id);

    const matchedTrip =
      startTrips.find(t => endTrips.includes(t)) || startTrips[0];

    if (!matchedTrip) {
      return res.json({ stops: [] });
    }

    let busNo = "Local Bus";

    const trip = trips.find(t => t.trip_id === matchedTrip);
    if (trip) {
      const route = routes.find(r => r.route_id === trip.route_id);
      if (route) {
        busNo =
          route.route_short_name ||
          route.route_long_name ||
          "Local Bus";
      }
    }

    const tripStops = stopTimes
      .filter(st => st.trip_id === matchedTrip)
      .sort((a, b) => a.stop_sequence - b.stop_sequence)
      .slice(0, 10);

    const finalStops = tripStops.map(st => {
      const stop = stops.find(s => s.stop_id === st.stop_id);
      return {
        name: stop?.stop_name || "Stop",
        lat: parseFloat(stop?.stop_lat),
        lon: parseFloat(stop?.stop_lon)
      };
    });

    res.json({
      busNo,
      stops: [
        { name: "Your Location", lat: userLat, lon: userLng },
        ...finalStops,
        { name: "Destination", lat: destLat, lon: destLng }
      ]
    });

  } catch (err) {
    console.log("❌ BUS ERROR:", err);
    res.json({ stops: [] });
  }
});

/* =========================
   🚀 SERVER
========================= */
app.listen(3000, () => {
  console.log("🚀 Server running on http://localhost:3000");
});