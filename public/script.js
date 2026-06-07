// ================= GLOBAL =================
let selectedGroup = "";
let selectedActivities = [];

// ================= SCROLL TO PLANNER =================
function scrollToPlanner() {
  const planner = document.getElementById("planner");

  if (planner) {
    planner.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

// ================= SELECT =================
function selectOption(event, type, value) {
  const cards = event.currentTarget.parentElement.parentElement.querySelectorAll(".option-card");
  cards.forEach(c => c.classList.remove("selected"));
  event.currentTarget.classList.add("selected");

  if (type === "group") selectedGroup = value;
}

// ================= ACTIVITIES =================
function toggleActivity(event, value) {
  const el = event.currentTarget;
  el.classList.toggle("selected");

  if (selectedActivities.includes(value)) {
    selectedActivities = selectedActivities.filter(v => v !== value);
  } else {
    selectedActivities.push(value);
  }
}

// ================= GENERATE =================
async function generateTrip() {
  try {
    const destination = document.getElementById("to").value.trim();
    const startDateVal = document.getElementById("startDate").value;
    const endDateVal = document.getElementById("endDate").value;

    const budget = parseInt(document.getElementById("budget").value);

    if (!destination) return alert("Enter destination");
    if (!startDateVal || !endDateVal) return alert("Select dates");
    if (!budget) return alert("Enter budget");
    if (!selectedGroup) return alert("Select group");

    const start = new Date(startDateVal);
    const end = new Date(endDateVal);
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

    localStorage.setItem("budget", budget);

    showLoading("✈️ AI planning your trip...");

    const response = await fetch("/generate", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        destination,
        days,
        budget,
        group: selectedGroup,
        activities: selectedActivities
      })
    });

    const data = await response.json();
    hideLoading();

    renderItinerary(data.plan, days, budget);

    document.getElementById("itinerary").scrollIntoView({ behavior: "smooth" });

  } catch (err) {
    console.log(err);
    showLoading("❌ Error generating trip");
  }
}

// ================= IMAGE =================
async function getPlaceImage(place) {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(place)}&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=300&format=json&origin=*`
    );

    const data = await res.json();
    const pages = data.query?.pages;

    if (!pages) return "https://source.unsplash.com/400x300/?travel";

    return Object.values(pages)[0].thumbnail?.source || "https://source.unsplash.com/400x300/?travel";

  } catch {
    return "https://source.unsplash.com/400x300/?travel";
  }
}

// ================= SPLIT =================
function splitPlace(text) {
  const parts = text.split("(");
  const main = parts[0].trim();
  const details = parts[1] || "";

  const [name, desc] = main.split(" - ");

  let time = "Not available";
  let fee = "Not available";

  const timeMatch = details.match(/Time:\s*([^,]+)/i);
  const feeMatch = details.match(/Entry Fee:\s*([^)]+)/i);

  if (timeMatch) time = timeMatch[1];
  if (feeMatch) fee = feeMatch[1];

  return {
    name: name || "Place",
    desc: desc || "",
    time,
    fee
  };
}

// ================= VALIDATION =================
function isRealPlace(text) {
  const t = text.toLowerCase();
  return !(t.includes("explore") || t.includes("relax") || t.includes("visit"));
}

// ================= RENDER =================
async function renderItinerary(plan, days, budget) {

  document.getElementById("itinerary").classList.remove("d-none");

  const timeline = document.getElementById("timeline");
  timeline.innerHTML = "";

  const perDayBudget = Math.floor(budget / days);

  let clean = plan.replace(/\*\*/g, "").trim();
  let daysArr = clean.split(/Day\s*\d+:/i).filter(d => d.trim()).slice(0, days);

  for (let i = 0; i < daysArr.length; i++) {

    let text = daysArr[i];

    let morning = extract(text, "Morning");
    let breakfast = extract(text, "Breakfast");

    let afternoon = extract(text, "Afternoon");
    let lunch = extract(text, "Lunch");

    let evening = extract(text, "Evening");
    let dinner = extract(text, "Dinner");

    if (!isRealPlace(morning)) continue;

    const m = splitPlace(morning);
    const a = splitPlace(afternoon);
    const e = splitPlace(evening);

    const div = document.createElement("div");
    div.className = "card shadow p-4 mb-4";

    div.innerHTML = `
      <h4 class="mb-3">📅 Day ${i+1}</h4>

      ${await placeBlock("🌅 Morning", m)}
      ${simpleBlock("🍳 Breakfast", breakfast)}

      ${await placeBlock("☀️ Afternoon", a)}
      ${simpleBlock("🍱 Lunch", lunch)}

      ${await placeBlock("🌙 Evening", e)}
      ${simpleBlock("🍽 Dinner", dinner)}

      <div class="text-primary mt-2 fw-bold">
        📊 Per Day Budget: ₹${perDayBudget}
      </div>

      <div class="text-success mt-2 fw-bold">
        💰 Total Budget: ₹${budget}
      </div>
    `;

    timeline.appendChild(div);
  }
}

// ================= PLACE BLOCK =================
async function placeBlock(title, data) {

  const img = await getPlaceImage(data.name);

  return `
    <div class="mb-3">
      <h6>${title}</h6>

      <div class="d-flex gap-3 border p-2 rounded">

        <img src="${img}" style="width:120px;height:80px;border-radius:8px;object-fit:cover">

        <div>
          <div style="font-weight:700;font-size:16px;">
            ${data.name}
          </div>

          <div style="color:#666;font-size:13px;">
            ${data.desc}
          </div>

          <div style="font-size:12px;">⏰ ${data.time}</div>
          <div style="font-size:12px;">💰 ${data.fee}</div>

          <button class="btn btn-sm btn-primary mt-1"
            onclick="openDetails('${data.name}')">
            Details
          </button>
        </div>

      </div>
    </div>
  `;
}

// ================= SIMPLE BLOCK =================
function simpleBlock(title, text) {
  return `
    <div class="mb-2">
      <h6>${title}</h6>
      <div class="border p-2 rounded" style="font-size:14px;">
        ${text || "Nearby restaurant"}
      </div>
    </div>
  `;
}

// ================= EXTRACT =================
function extract(text, label) {
  const regex = new RegExp(label + "\\s*:\\s*([\\s\\S]*?)(?=Morning:|Afternoon:|Evening:|Breakfast:|Lunch:|Dinner:|$)", "i");
  const match = text.match(regex);
  return match ? match[1].trim() : "";
}

// ================= DETAILS =================
function openDetails(place) {
  window.location.href = `details.html?place=${encodeURIComponent(place)}`;
}

// ================= LOADING =================
function showLoading(msg) {
  const el = document.getElementById("loading");
  el.innerHTML = `<div class="alert alert-info text-center">${msg}</div>`;
  el.classList.remove("d-none");
}

function hideLoading() {
  document.getElementById("loading").classList.add("d-none");
}