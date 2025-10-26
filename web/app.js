const STORAGE_KEY = "urban-monitoring-tracker-config";

const defaultTrackers = [
  {
    id: "nyc-weather",
    name: "NYC Weather Snapshot",
    category: "Weather",
    location: "Central Park, New York City",
    description:
      "Current observations blended with a short-term forecast outlook for Midtown Manhattan.",
    async fetchData() {
      // Replace this simulation with a real API integration such as the
      // National Weather Service or OpenWeatherMap.
      await sleep(200);
      const now = new Date();
      return {
        value: 71,
        unit: "°F",
        humidity: "78%",
        wind: "5 mph NE",
        feelsLike: "73°F",
        summary: "Cloud cover with scattered showers",
        outlook: [
          { label: "Next 3h", detail: "Light rain, temp 70°F" },
          { label: "Tonight", detail: "Drier, temp dropping to 62°F" },
        ],
        updatedAt: now.toISOString(),
      };
    },
    customRender(data, bodyEl) {
      bodyEl.replaceChildren(
        createMetric("Temperature", `${data.value}${data.unit}`),
        createMetric("Feels like", data.feelsLike),
        createMetric("Humidity", data.humidity),
        createMetric("Wind", data.wind),
        createMetric(
          "Summary",
          data.summary,
          data.outlook.map((entry) => `${entry.label}: ${entry.detail}`).join("\n")
        )
      );
    },
  },
  {
    id: "nyc-subway",
    name: "NYC Subway Ridership",
    category: "Transit",
    location: "MTA Subway, New York City",
    description:
      "Estimated subway turnstile entries compared with the same day last year.",
    async fetchData() {
      await sleep(250);
      return {
        value: 3.1,
        unit: "million entries",
        updatedAt: new Date().toISOString(),
        change: "+6.4% vs LY",
        busiestLines: [
          { line: "4/5/6", load: "92%" },
          { line: "L", load: "88%" },
          { line: "N/Q/R/W", load: "84%" },
        ],
        incidents: "2 minor delays reported on the A line",
      };
    },
    customRender(data, bodyEl) {
      const busiestList = document.createElement("ul");
      busiestList.className = "metric-meta-list";
      data.busiestLines.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = `${item.line}: ${item.load} peak load`;
        busiestList.appendChild(li);
      });

      bodyEl.replaceChildren(
        createMetric("Daily Entries", `${data.value.toFixed(1)} ${data.unit}`),
        createMetric("Trend", data.change),
        createMetric("Operational Notes", data.incidents),
        createMetric("Busiest Corridors", "", busiestList)
      );
    },
  },
  {
    id: "houston-metro",
    name: "Houston METRO Rail",
    category: "Transit",
    location: "METRORail, Houston",
    description:
      "Ridership and service status for Houston's METRORail network.",
    async fetchData() {
      await sleep(180);
      return {
        value: 56000,
        unit: "boardings",
        updatedAt: new Date().toISOString(),
        change: "+3.2% week-over-week",
        serviceStatus: "All lines operating on schedule",
        notes: "Expect crowding near Downtown during convention hours.",
      };
    },
    customRender(data, bodyEl) {
      bodyEl.replaceChildren(
        createMetric("Weekday Boardings", data.value.toLocaleString()),
        createMetric("Trend", data.change),
        createMetric("Service", data.serviceStatus),
        createMetric("Field Notes", data.notes)
      );
    },
  },
];

const cardsContainer = document.querySelector(".cards");
const template = document.getElementById("card-template");
const filterSelect = document.getElementById("category-filter");
const refreshInput = document.getElementById("refresh-interval");
const applyRefreshButton = document.getElementById("apply-refresh");
const trackerForm = document.getElementById("tracker-form");
const trackerNameInput = document.getElementById("tracker-name");
const trackerCategoryInput = document.getElementById("tracker-category");
const trackerUrlInput = document.getElementById("tracker-url");
const trackerDescriptionInput = document.getElementById("tracker-description");

const trackers = new Map();
let autoRefreshHandle = null;
let autoRefreshIntervalMinutes = Number.parseInt(refreshInput.value, 10) || 10;

/**
 * Initialize the dashboard.
 */
function init() {
  const persistedTrackers = loadUserTrackers();
  const sources = [...defaultTrackers, ...persistedTrackers];
  sources.forEach((tracker) => registerTracker(tracker));
  populateCategoryFilter();
  loadAllVisibleCards();
  setupAutoRefresh();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearAutoRefresh();
  } else {
    setupAutoRefresh();
    loadAllVisibleCards();
  }
});

applyRefreshButton?.addEventListener("click", () => {
  const minutes = Number.parseInt(refreshInput.value, 10);
  if (Number.isFinite(minutes) && minutes > 0) {
    autoRefreshIntervalMinutes = minutes;
    setupAutoRefresh();
  }
});

filterSelect?.addEventListener("change", () => {
  const selected = filterSelect.value;
  document
    .querySelectorAll(".card")
    .forEach((card) => card.classList.toggle("hidden", selected !== "all" && card.dataset.category !== selected));
});

trackerForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = trackerNameInput.value.trim();
  const category = trackerCategoryInput.value.trim();
  const url = trackerUrlInput.value.trim();
  const description = trackerDescriptionInput.value.trim();

  if (!name || !category || !url) {
    return;
  }

  const tracker = createRemoteTracker({ name, category, url, description });
  registerTracker(tracker, { persist: true });
  populateCategoryFilter();
  await loadCard(tracker.id);
  trackerForm.reset();
});

function createRemoteTracker({ name, category, url, description }) {
  const id = `user-${crypto.randomUUID?.() ?? Date.now().toString(36)}`;

  return {
    id,
    name,
    category,
    location: url,
    description: description || "Custom JSON feed",
    endpoint: url,
    async fetchData() {
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }
      return response.json();
    },
  };
}

function registerTracker(tracker, options = {}) {
  if (trackers.has(tracker.id)) {
    return;
  }

  trackers.set(tracker.id, tracker);
  const card = createCard(tracker);
  cardsContainer?.appendChild(card);

  if (options.persist) {
    const persisted = loadUserTrackers();
    persisted.push({
      id: tracker.id,
      name: tracker.name,
      category: tracker.category,
      description: tracker.description,
      endpoint: tracker.endpoint,
      location: tracker.location,
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  }
}

function createCard(tracker) {
  const clone = template.content.firstElementChild.cloneNode(true);
  clone.dataset.id = tracker.id;
  clone.dataset.category = tracker.category.toLowerCase();

  const title = clone.querySelector(".card-title");
  const locationEl = clone.querySelector(".card-location");
  const categoryEl = clone.querySelector(".card-category");
  const bodyEl = clone.querySelector(".card-body");
  const updatedEl = clone.querySelector(".card-updated");
  const refreshButton = clone.querySelector(".card-refresh");

  title.textContent = tracker.name;
  locationEl.textContent = tracker.location ?? "";
  categoryEl.textContent = tracker.category;
  updatedEl.textContent = "Awaiting data";
  updatedEl.dateTime = "";
  bodyEl.textContent = tracker.description ?? "";

  refreshButton.addEventListener("click", () => loadCard(tracker.id));

  return clone;
}

async function loadAllVisibleCards() {
  const visibleCards = Array.from(cardsContainer.querySelectorAll(".card")).filter(
    (card) => !card.classList.contains("hidden")
  );
  await Promise.all(visibleCards.map((card) => loadCard(card.dataset.id)));
}

async function loadCard(trackerId) {
  const tracker = trackers.get(trackerId);
  if (!tracker) return;

  const card = cardsContainer.querySelector(`.card[data-id="${trackerId}"]`);
  if (!card) return;

  const bodyEl = card.querySelector(".card-body");
  const updatedEl = card.querySelector(".card-updated");
  const refreshButton = card.querySelector(".card-refresh");

  setCardBusy(card, true);
  refreshButton.disabled = true;
  refreshButton.textContent = "Loading";

  try {
    const data = await tracker.fetchData();
    renderCardBody(tracker, data, bodyEl);
    const updatedAt = extractUpdatedAt(data);
    if (updatedAt) {
      updatedEl.textContent = `Updated ${formatRelativeTime(updatedAt)}`;
      updatedEl.dateTime = new Date(updatedAt).toISOString();
    } else {
      updatedEl.textContent = "Updated time unavailable";
      updatedEl.dateTime = "";
    }
  } catch (error) {
    console.error(error);
    bodyEl.replaceChildren(createErrorState(error));
    updatedEl.textContent = "Unable to refresh";
    updatedEl.dateTime = "";
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "Refresh";
    setCardBusy(card, false);
  }
}

function renderCardBody(tracker, data, bodyEl) {
  if (typeof tracker.customRender === "function") {
    tracker.customRender(data, bodyEl);
    return;
  }

  const value = data.value ?? "";
  const unit = data.unit ?? "";
  const details = data.details;
  const description = tracker.description ?? "";

  const fragments = [];
  if (value !== "") {
    fragments.push(createMetric("Value", `${value}${unit ? ` ${unit}` : ""}`));
  }
  if (description) {
    fragments.push(createMetric("Description", description));
  }
  if (details && typeof details === "object") {
    fragments.push(createMetric("Details", JSON.stringify(details, null, 2)));
  }

  if (fragments.length === 0) {
    fragments.push(createMetric("Payload", JSON.stringify(data, null, 2)));
  }

  bodyEl.replaceChildren(...fragments);
}

function extractUpdatedAt(data) {
  if (!data) return null;
  if (data.updatedAt) return data.updatedAt;
  if (data.timestamp) return data.timestamp;
  if (data.lastUpdated) return data.lastUpdated;
  return null;
}

function setCardBusy(card, busy) {
  card.toggleAttribute("aria-busy", busy);
  card.classList.toggle("loading", busy);
}

function createMetric(label, value, meta) {
  const wrapper = document.createElement("div");
  wrapper.className = "metric";

  const labelEl = document.createElement("p");
  labelEl.className = "metric-label";
  labelEl.textContent = label;

  wrapper.appendChild(labelEl);

  if (value) {
    const valueEl = document.createElement("p");
    valueEl.className = "metric-value";
    valueEl.textContent = value;
    wrapper.appendChild(valueEl);
  }

  if (meta) {
    const metaEl = document.createElement("p");
    metaEl.className = "metric-meta";
    if (typeof meta === "string") {
      metaEl.textContent = meta;
    } else {
      metaEl.append(meta);
    }
    wrapper.appendChild(metaEl);
  }

  return wrapper;
}

function createErrorState(error) {
  const wrapper = document.createElement("div");
  wrapper.className = "metric";

  const labelEl = document.createElement("p");
  labelEl.className = "metric-label";
  labelEl.textContent = "Error";

  const valueEl = document.createElement("p");
  valueEl.className = "metric-value";
  valueEl.textContent = error.message || "Unable to load data";

  wrapper.append(labelEl, valueEl);
  return wrapper;
}

function populateCategoryFilter() {
  const categories = new Set(["all"]);
  trackers.forEach((tracker) => categories.add(tracker.category.toLowerCase()));

  filterSelect.replaceChildren(
    ...Array.from(categories, (category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category === "all" ? "All trackers" : capitalize(category);
      return option;
    })
  );
}

function loadUserTrackers() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description,
      location: item.location,
      endpoint: item.endpoint,
      async fetchData() {
        const response = await fetch(item.endpoint, { cache: "no-cache" });
        if (!response.ok) {
          throw new Error(`Request failed (${response.status})`);
        }
        return response.json();
      },
    }));
  } catch (error) {
    console.error("Unable to parse saved trackers", error);
    return [];
  }
}

function setupAutoRefresh() {
  clearAutoRefresh();
  autoRefreshHandle = window.setInterval(() => {
    if (document.hidden) return;
    loadAllVisibleCards();
  }, autoRefreshIntervalMinutes * 60 * 1000);
}

function clearAutoRefresh() {
  if (autoRefreshHandle) {
    window.clearInterval(autoRefreshHandle);
    autoRefreshHandle = null;
  }
}

function formatRelativeTime(timestamp) {
  const date = new Date(timestamp);
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.round(diffMs / 60000);

  if (!Number.isFinite(diffMinutes)) return date.toLocaleString();
  if (diffMinutes < 1) return "just now";
  if (diffMinutes === 1) return "1 minute ago";
  if (diffMinutes < 60) return `${diffMinutes} minutes ago`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours === 1) return "1 hour ago";
  if (diffHours < 24) return `${diffHours} hours ago`;

  const diffDays = Math.round(diffHours / 24);
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleString();
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

window.addEventListener("load", init);
