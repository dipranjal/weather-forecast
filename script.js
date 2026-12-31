const API = {
  geo: "https://geocoding-api.open-meteo.com/v1/search?count=1&name=",
  forecast: "https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto"
};

// Weather codes, grouped: [codes, label, icon]
const WEATHER = [
  [[0], "Clear", "☀︎"],
  [[1, 2], "Partly cloudy", "⛅︎"],
  [[3], "Cloudy", "☁︎"],
  [[45, 48], "Fog", "≋"],
  [[51, 53, 55, 56, 57], "Drizzle", "☂︎"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "Rain", "☔︎"],
  [[71, 73, 75, 77, 85, 86], "Snow", "❄︎"],
  [[95, 96, 99], "Thunderstorm", "⚡︎"]
];

const form = document.getElementById("form");
const input = document.getElementById("city");
const button = document.getElementById("search");
const statusBox = document.getElementById("status");
const current = document.getElementById("current");
const forecast = document.getElementById("forecast");

function describe(code) {
  const match = WEATHER.find(([codes]) => codes.includes(code));
  return match ? { label: match[1], icon: match[2] } : { label: "Unknown", icon: "?" };
}

function setStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
}

function validate(name) {
  if (!name) return "Type a city name.";
  if (name.length < 2) return "Type at least 2 characters.";
  if (!/^[\p{L}\p{M} .'’-]+$/u.test(name)) return "Use letters, spaces, hyphens or apostrophes only.";
  return "";
}

async function getJSON(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("The weather service is not responding. Try again shortly.");
  return response.json();
}

async function findCity(name) {
  const data = await getJSON(API.geo + encodeURIComponent(name));
  if (!data.results?.length) throw new Error("City not found. Check the spelling.");
  return data.results[0];
}

function getWeather(lat, lon) {
  return getJSON(`${API.forecast}&latitude=${lat}&longitude=${lon}`);
}

function add(parent, tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
  return element;
}

function render(city, weather) {
  const now = describe(weather.current.weather_code);
  add(current, "h2", [city.name, city.country].filter(Boolean).join(", "));
  add(current, "p", now.icon, "icon").setAttribute("aria-hidden", "true");
  add(current, "p", `${Math.round(weather.current.temperature_2m)}°C`, "temp");
  add(current, "p", now.label, "label");

  const tips = {
    clear: "Sunny side up. Sunscreen and water.",
    cloud: "Soft-light day. Great for photos.",
    rain: "Umbrella era. Don’t skip it.",
    storm: "Stay in. Snacks and a movie.",
    snow: "Layer up. Hot chocolate weather."
  };
  const code = weather.current.weather_code;
  const mood = code >= 95 ? "storm" : (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow"
    : code >= 51 ? "rain" : code >= 2 ? "cloud" : "clear";
  document.body.dataset.mood = mood;
  add(current, "p", tips[mood], "tip");

  const daily = weather.daily;
  daily.time.forEach((date, i) => {
    const day = describe(daily.weather_code[i]);
    const card = add(forecast, "article", "", "day");
    add(card, "h3", new Date(date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }));
    add(card, "p", day.icon, "icon").setAttribute("aria-hidden", "true");
    add(card, "p", day.label);
    add(card, "p", `High ${Math.round(daily.temperature_2m_max[i])}°`);
    add(card, "p", `Low ${Math.round(daily.temperature_2m_min[i])}°`);
  });
}

async function search(name) {
  current.replaceChildren();
  forecast.replaceChildren();
  delete document.body.dataset.mood;
  const problem = validate(name);
  if (problem) return setStatus(problem, true);

  button.disabled = true;
  setStatus("Loading…");
  try {
    const city = await findCity(name);
    const weather = await getWeather(city.latitude, city.longitude);
    render(city, weather);
    setStatus("Weather updated.");
    try { localStorage.setItem("lastCity", name); } catch {}
  } catch (error) {
    const network = error.name === "TypeError" || error.name === "TimeoutError";
    setStatus(network ? "Network problem. Check your connection and try again." : error.message, true);
  } finally {
    button.disabled = false;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  clearTimeout(timer);
  if (!button.disabled) search(input.value.trim());
});

document.querySelectorAll(".chips button").forEach(chip => {
  chip.addEventListener("click", () => {
    if (button.disabled) return;
    clearTimeout(timer);
    input.value = chip.textContent;
    search(chip.textContent);
  });
});

// Debounce: check the input after typing pauses, without calling the API
let timer;
input.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (button.disabled) return;
    const name = input.value.trim();
    setStatus(name ? validate(name) : "", Boolean(name && validate(name)));
  }, 500);
});

let saved = null;
try { saved = localStorage.getItem("lastCity"); } catch {}
if (saved) {
  input.value = saved;
  search(saved);
}