const STORAGE_KEYS = {
  entries: "caffeine-tracker-entries",
  settings: "caffeine-tracker-settings"
};

const DEFAULT_HALF_LIFE_HOURS = 5;
const DEFAULT_BEDTIME = "22:00";
const DEFAULT_BODY_WEIGHT = 200;
const DEFAULT_BODY_WEIGHT_UNIT = "lbs";
const CHART_INTERVAL_MINUTES = 10;

let entries = [];
let settings = {
  halfLifeHours: DEFAULT_HALF_LIFE_HOURS,
  bedtime: DEFAULT_BEDTIME,
  bodyWeight: DEFAULT_BODY_WEIGHT,
  bodyWeightUnit: DEFAULT_BODY_WEIGHT_UNIT
};
let sortOrder = "desc";
let caffeineChart = null;

const elements = {
  form: document.getElementById("entry-form"),
  amountInput: document.getElementById("amount-input"),
  timeInput: document.getElementById("time-input"),
  labelInput: document.getElementById("label-input"),
  formMessage: document.getElementById("form-message"),
  halfLifeInput: document.getElementById("half-life-input"),
  bodyWeightInput: document.getElementById("body-weight-input"),
  bodyWeightUnitInput: document.getElementById("body-weight-unit-input"),
  bedtimeInput: document.getElementById("bedtime-input"),
  totalToday: document.getElementById("total-today"),
  currentLevel: document.getElementById("current-level"),
  currentMgKg: document.getElementById("current-mgkg"),
  currentEffect: document.getElementById("current-effect"),
  peakLevel: document.getElementById("peak-level"),
  peakMgKg: document.getElementById("peak-mgkg"),
  peakEffect: document.getElementById("peak-effect"),
  bedtimeLevel: document.getElementById("bedtime-level"),
  bedtimeMgKg: document.getElementById("bedtime-mgkg"),
  bedtimeEffect: document.getElementById("bedtime-effect"),
  entriesBody: document.getElementById("entries-body"),
  emptyState: document.getElementById("empty-state"),
  sortSelect: document.getElementById("sort-select"),
  clearAllButton: document.getElementById("clear-all-button"),
  chartCanvas: document.getElementById("caffeine-chart")
};

document.addEventListener("DOMContentLoaded", initializeApp);

function initializeApp() {
  entries = loadEntries();
  settings = loadSettings();

  setDefaultTime();
  hydrateSettingsInputs();
  bindEvents();
  renderApp();
}

function bindEvents() {
  elements.form.addEventListener("submit", addEntry);
  elements.sortSelect.addEventListener("change", handleSortChange);
  elements.clearAllButton.addEventListener("click", clearEntries);
  elements.entriesBody.addEventListener("click", handleEntryActions);
  elements.halfLifeInput.addEventListener("change", updateSettingsFromInputs);
  elements.bodyWeightInput.addEventListener("change", updateSettingsFromInputs);
  elements.bodyWeightUnitInput.addEventListener("change", updateSettingsFromInputs);
  elements.bedtimeInput.addEventListener("change", updateSettingsFromInputs);
}

function loadEntries() {
  const rawEntries = localStorage.getItem(STORAGE_KEYS.entries);

  if (!rawEntries) {
    return [];
  }

  try {
    const parsedEntries = JSON.parse(rawEntries);

    if (!Array.isArray(parsedEntries)) {
      return [];
    }

    return parsedEntries.filter(isValidStoredEntry);
  } catch (error) {
    console.error("Unable to parse saved entries:", error);
    return [];
  }
}

function saveEntries() {
  localStorage.setItem(STORAGE_KEYS.entries, JSON.stringify(entries));
}

function loadSettings() {
  const rawSettings = localStorage.getItem(STORAGE_KEYS.settings);

  if (!rawSettings) {
    return { ...settings };
  }

  try {
    const parsedSettings = JSON.parse(rawSettings);
    const halfLife = Number(parsedSettings.halfLifeHours);
    const bodyWeight = Number(parsedSettings.bodyWeight);
    const bodyWeightUnit = parsedSettings.bodyWeightUnit === "kg" ? "kg" : DEFAULT_BODY_WEIGHT_UNIT;

    return {
      halfLifeHours: Number.isFinite(halfLife) && halfLife > 0 ? halfLife : DEFAULT_HALF_LIFE_HOURS,
      bedtime: isValidTimeString(parsedSettings.bedtime) ? parsedSettings.bedtime : DEFAULT_BEDTIME,
      bodyWeight: Number.isFinite(bodyWeight) && bodyWeight > 0 ? bodyWeight : DEFAULT_BODY_WEIGHT,
      bodyWeightUnit
    };
  } catch (error) {
    console.error("Unable to parse settings:", error);
    return { ...settings };
  }
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
}

function addEntry(event) {
  event.preventDefault();

  const amount = Number(elements.amountInput.value);
  const time = elements.timeInput.value;
  const label = elements.labelInput.value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    showFormMessage("Enter a positive caffeine amount in milligrams.", "error");
    elements.amountInput.focus();
    return;
  }

  if (!isValidTimeString(time)) {
    showFormMessage("Choose a valid intake time.", "error");
    elements.timeInput.focus();
    return;
  }

  const entry = {
    id: generateEntryId(),
    amountMg: amount,
    time,
    label
  };

  entries.push(entry);
  saveEntries();

  elements.form.reset();
  setDefaultTime();
  showFormMessage("Entry added.", "success");
  renderApp();
}

function deleteEntry(entryId) {
  entries = entries.filter((entry) => entry.id !== entryId);
  saveEntries();
  renderApp();
}

function clearEntries() {
  if (entries.length === 0) {
    showFormMessage("There are no entries to clear.", "error");
    return;
  }

  const confirmed = window.confirm("Clear all caffeine entries for today?");

  if (!confirmed) {
    return;
  }

  entries = [];
  saveEntries();
  showFormMessage("All entries cleared.", "success");
  renderApp();
}

function calculateRemainingCaffeine(doseMg, intakeDate, targetDate, halfLifeHours) {
  if (!(intakeDate instanceof Date) || Number.isNaN(intakeDate.getTime())) {
    return 0;
  }

  if (!(targetDate instanceof Date) || Number.isNaN(targetDate.getTime())) {
    return 0;
  }

  if (targetDate < intakeDate || halfLifeHours <= 0) {
    return 0;
  }

  const elapsedHours = (targetDate.getTime() - intakeDate.getTime()) / (1000 * 60 * 60);
  return doseMg * Math.pow(0.5, elapsedHours / halfLifeHours);
}

function calculateTotalCaffeineAtTime(allEntries, targetDate, halfLifeHours) {
  // Each dose contributes independently, so we sum the remaining amount from every entry.
  return allEntries.reduce((total, entry) => {
    const intakeDate = createDateFromTimeString(entry.time);
    return total + calculateRemainingCaffeine(entry.amountMg, intakeDate, targetDate, halfLifeHours);
  }, 0);
}

function generateChartSeries(allEntries, halfLifeHours) {
  // Build a full-day series so the chart shows the rise and decay curve across the day.
  const startOfDay = createDateFromTimeString("00:00");
  const endOfDay = createDateFromTimeString("23:59");
  const labels = [];
  const values = [];

  for (let current = new Date(startOfDay); current <= endOfDay; current = addMinutes(current, CHART_INTERVAL_MINUTES)) {
    labels.push(formatTime(current));
    values.push(roundToOneDecimal(calculateTotalCaffeineAtTime(allEntries, current, halfLifeHours)));
  }

  return { labels, values };
}

function renderChart() {
  const { labels, values } = generateChartSeries(entries, settings.halfLifeHours);

  // Chart.js keeps internal state, so destroy the previous instance before recreating it.
  if (caffeineChart) {
    caffeineChart.destroy();
  }

  caffeineChart = new Chart(elements.chartCanvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Estimated caffeine (mg)",
          data: values,
          borderColor: "#c7692b",
          backgroundColor: "rgba(199, 105, 43, 0.16)",
          borderWidth: 3,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false
      },
      plugins: {
        title: {
          display: true,
          text: "Estimated caffeine level throughout the day"
        },
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label(context) {
              return `${context.parsed.y.toFixed(1)} mg`;
            }
          }
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: "Time of day"
          },
          ticks: {
            autoSkip: true,
            maxTicksLimit: 12
          },
          grid: {
            color: "rgba(76, 59, 39, 0.08)"
          }
        },
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: "Estimated caffeine in body (mg)"
          },
          grid: {
            color: "rgba(76, 59, 39, 0.08)"
          }
        }
      }
    }
  });
}

function renderEntries() {
  const sortedEntries = getSortedEntries(entries, sortOrder);

  if (sortedEntries.length === 0) {
    elements.entriesBody.innerHTML = "";
    elements.emptyState.hidden = false;
    return;
  }

  const rowsMarkup = sortedEntries.map((entry) => `
    <tr>
      <td>${escapeHtml(formatTime(createDateFromTimeString(entry.time)))}</td>
      <td>${entry.label ? escapeHtml(entry.label) : '<span class="entry-label-muted">Unlabeled</span>'}</td>
      <td><span class="amount-pill">${entry.amountMg} mg</span></td>
      <td>
        <button class="icon-button" type="button" data-entry-id="${entry.id}" aria-label="Delete entry at ${entry.time}">
          Delete
        </button>
      </td>
    </tr>
  `).join("");

  elements.entriesBody.innerHTML = rowsMarkup;
  elements.emptyState.hidden = true;
}

function renderSummary() {
  const now = new Date();
  const chartSeries = generateChartSeries(entries, settings.halfLifeHours);
  const bedtimeDate = createDateFromTimeString(settings.bedtime);
  const bodyWeightKg = getBodyWeightKg(settings.bodyWeight, settings.bodyWeightUnit);

  const totalToday = entries.reduce((total, entry) => total + entry.amountMg, 0);
  const currentLevel = calculateTotalCaffeineAtTime(entries, now, settings.halfLifeHours);
  const peakLevel = Math.max(0, ...chartSeries.values);
  const bedtimeLevel = calculateTotalCaffeineAtTime(entries, bedtimeDate, settings.halfLifeHours);
  const currentMgPerKg = calculateMgPerKg(currentLevel, bodyWeightKg);
  const peakMgPerKg = calculateMgPerKg(peakLevel, bodyWeightKg);
  const bedtimeMgPerKg = calculateMgPerKg(bedtimeLevel, bodyWeightKg);

  elements.totalToday.textContent = `${roundToOneDecimal(totalToday)} mg`;
  elements.currentLevel.textContent = `${roundToOneDecimal(currentLevel)} mg`;
  elements.currentMgKg.textContent = formatMgPerKg(currentMgPerKg);
  elements.peakLevel.textContent = `${roundToOneDecimal(peakLevel)} mg`;
  elements.peakMgKg.textContent = formatMgPerKg(peakMgPerKg);
  elements.bedtimeLevel.textContent = `${roundToOneDecimal(bedtimeLevel)} mg`;
  elements.bedtimeMgKg.textContent = formatMgPerKg(bedtimeMgPerKg);
  elements.currentEffect.textContent = getMgKgEffectLabel(currentMgPerKg);
  elements.peakEffect.textContent = getMgKgEffectLabel(peakMgPerKg);
  elements.bedtimeEffect.textContent = getSleepImpactLabel(bedtimeMgPerKg);
}

function renderApp() {
  renderSummary();
  renderChart();
  renderEntries();
}

function handleEntryActions(event) {
  const button = event.target.closest("[data-entry-id]");

  if (!button) {
    return;
  }

  deleteEntry(button.dataset.entryId);
}

function handleSortChange(event) {
  sortOrder = event.target.value === "asc" ? "asc" : "desc";
  renderEntries();
}

function updateSettingsFromInputs() {
  const nextHalfLife = Number(elements.halfLifeInput.value);
  const nextBodyWeight = Number(elements.bodyWeightInput.value);
  const nextBodyWeightUnit = elements.bodyWeightUnitInput.value === "kg" ? "kg" : "lbs";
  const nextBedtime = elements.bedtimeInput.value;

  if (!Number.isFinite(nextHalfLife) || nextHalfLife <= 0) {
    elements.halfLifeInput.value = settings.halfLifeHours;
    showFormMessage("Half-life must be a positive number of hours.", "error");
    return;
  }

  if (!Number.isFinite(nextBodyWeight) || nextBodyWeight <= 0) {
    elements.bodyWeightInput.value = settings.bodyWeight;
    showFormMessage("Body weight must be a positive number.", "error");
    return;
  }

  settings.halfLifeHours = nextHalfLife;
  settings.bodyWeight = nextBodyWeight;
  settings.bodyWeightUnit = nextBodyWeightUnit;

  if (isValidTimeString(nextBedtime)) {
    settings.bedtime = nextBedtime;
  }

  saveSettings();
  showFormMessage("Settings updated.", "success");
  renderApp();
}

function hydrateSettingsInputs() {
  elements.halfLifeInput.value = String(settings.halfLifeHours);
  elements.bodyWeightInput.value = String(settings.bodyWeight);
  elements.bodyWeightUnitInput.value = settings.bodyWeightUnit;
  elements.bedtimeInput.value = settings.bedtime;
  elements.sortSelect.value = sortOrder;
}

function setDefaultTime() {
  elements.timeInput.value = getCurrentTimeString();
}

function showFormMessage(message, type) {
  elements.formMessage.textContent = message;
  elements.formMessage.className = `form-message ${type}`;
}

function getSortedEntries(allEntries, order) {
  return [...allEntries].sort((entryA, entryB) => {
    const timeA = createDateFromTimeString(entryA.time).getTime();
    const timeB = createDateFromTimeString(entryB.time).getTime();
    return order === "asc" ? timeA - timeB : timeB - timeA;
  });
}

function createDateFromTimeString(timeString) {
  // Entries store only a time, so calculations always anchor that time to today's date.
  const now = new Date();
  const [hours, minutes] = timeString.split(":").map(Number);

  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );
}

function getCurrentTimeString() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function formatTime(date) {
  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function roundToOneDecimal(value) {
  return Math.round(value * 10) / 10;
}

function roundToTwoDecimals(value) {
  return Math.round(value * 100) / 100;
}

function getBodyWeightKg(weightValue, unit) {
  if (!Number.isFinite(weightValue) || weightValue <= 0) {
    return DEFAULT_BODY_WEIGHT / 2.20462;
  }

  return unit === "kg" ? weightValue : weightValue / 2.20462;
}

function calculateMgPerKg(caffeineMg, bodyWeightKg) {
  if (!Number.isFinite(caffeineMg) || !Number.isFinite(bodyWeightKg) || bodyWeightKg <= 0) {
    return 0;
  }

  return caffeineMg / bodyWeightKg;
}

function getMgKgEffectLabel(mgPerKg) {
  if (mgPerKg < 1) {
    return "Below noticeable range";
  }

  if (mgPerKg < 3) {
    return "Mild alertness";
  }

  if (mgPerKg <= 6) {
    return "Strong cognitive/physical boost";
  }

  if (mgPerKg < 10) {
    return "Jittery, diminishing returns";
  }

  return "Pushing into uncomfortable territory";
}

function getSleepImpactLabel(mgPerKg) {
  if (mgPerKg < 0.5) {
    return "Minimal impact";
  }

  if (mgPerKg < 1.5) {
    return "Mild sleep disruption possible";
  }

  if (mgPerKg <= 3) {
    return "Likely reduced sleep quality";
  }

  return "Significant sleep disruption";
}

function formatMgPerKg(mgPerKg) {
  return `${roundToTwoDecimals(mgPerKg)} mg/kg`;
}

function generateEntryId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `entry-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isValidTimeString(value) {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
}

function isValidStoredEntry(entry) {
  return Boolean(
    entry &&
    typeof entry.id === "string" &&
    Number.isFinite(Number(entry.amountMg)) &&
    Number(entry.amountMg) > 0 &&
    isValidTimeString(entry.time) &&
    typeof entry.label === "string"
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
