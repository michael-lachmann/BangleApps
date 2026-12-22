// citytz - city-based timezone library for Bangle.js
// Stored as "citytz" module in Storage

var S = require("Storage");
var data = null;

function load() {
  if (!data) {
    try {
      data = JSON.parse(S.read("citytz.cities.json"));
    } catch(e) {
      data = { rules:{}, cities:[] };
    }
  }
  return data;
}

function list() {
  return load().cities.map(function(c) { return c[0]; });
}

function selected() {
  var s = S.readJSON("citytz.json", true);
  return s ? s.city || null : null;
}

function select(name) {
  // name can be null for "Automatic"
  S.write("citytz.json", { city: name });
}

function getCity(name) {
  var cities = load().cities;
  for (var i = 0; i < cities.length; i++) {
    if (cities[i][0] === name) return cities[i];
  }
  return null;
}

// Compute the nth dowNumber-th occurrence of dow in month of year
// dowNumber: 0=first, 1=second, 2=third, 3=fourth, 4=last
// Returns the day-of-month (1-based)
function nthDow(year, month, dowNumber, dow) {
  var first = utcDay(year, month, 1);
  var day = 1 + ((dow - (first + 4) % 7 + 7) % 7);
  if (dowNumber < 4) return day + dowNumber * 7;
  var last = utcDay(year, month + 1, 1) - 1;
  return last - first + 1 - (((last + 4) % 7 - dow + 7) % 7);
}

// Days since 1970-01-01 (month is 0-11, or 12 for next January)
function utcDay(y, m, d) {
  if (m > 11) { y++; m -= 12; }
  if (m < 2) y--;
  return 365*y + Math.floor(y/4) - Math.floor(y/100) + Math.floor(y/400) +
    Math.floor((153*((m + 10) % 12) + 2) / 5) + d - 1 - 719468;
}

// Compute UTC timestamp (ms) when DST transition happens for a given year
// rule is [startDowNumber, startDow, startMonth, startDayOffset, startTimeOfDay,
//          endDowNumber, endDow, endMonth, endDayOffset, endTimeOfDay]
// offsetMin: the standard offset in minutes (positive east)
// dstOffset: minutes DST adds (60)
// Returns { start, end } in UTC ms. For southern hemisphere, end may be in next year.
function dstTransitionsUTC(year, rule, offsetMin, dstOffset) {
  var sDowNum = rule[0], sDow = rule[1], sMonth = rule[2], sOff = rule[3], sTime = rule[4];
  var eDowNum = rule[5], eDow = rule[6], eMonth = rule[7], eOff = rule[8], eTime = rule[9];

  // DST start: local time = startTimeOfDay, convert to UTC by subtracting standard offset
  var startDay = nthDow(year, sMonth, sDowNum, sDow) + sOff;
  var startUTC = utcDay(year, sMonth, startDay) * 86400000 + sTime * 60000 - offsetMin * 60000;

  // DST end: local time = endTimeOfDay in DST (standard+dstOffset), convert to UTC
  // Try same year first
  var endDay = nthDow(year, eMonth, eDowNum, eDow) + eOff;
  var endUTC = utcDay(year, eMonth, endDay) * 86400000 + eTime * 60000 - (offsetMin + dstOffset) * 60000;

  // If end is before start, it's in the next year (southern hemisphere pattern)
  if (endUTC <= startUTC) {
    endDay = nthDow(year + 1, eMonth, eDowNum, eDow) + eOff;
    endUTC = utcDay(year + 1, eMonth, endDay) * 86400000 + eTime * 60000 - (offsetMin + dstOffset) * 60000;
  }

  return { start: startUTC, end: endUTC };
}

// Returns the offset in minutes from UTC at the given UTC millisecond timestamp
// This does NOT change the system timezone
function localMinutes(city, utcMs) {
  var d = load();
  var cityData = getCity(city);
  if (!cityData) return 0;

  var offsetMin = cityData[1]; // standard offset in minutes
  var ruleId = cityData[2];

  if (!ruleId) return offsetMin; // no DST

  var rule = d.rules[ruleId];
  if (!rule) return offsetMin;

  var date = new Date(utcMs);
  var year = date.getFullYear();

  // Check this year's DST period
  var t = dstTransitionsUTC(year, rule, offsetMin, 60);
  if (utcMs >= t.start && utcMs < t.end) {
    return offsetMin + 60; // DST active
  }

  // For southern hemisphere, DST may span from previous year
  // e.g. Sydney: starts Oct 2025, ends Apr 2026
  // If we're in Jan-Mar of current year, check previous year's period
  var southern = rule[2] > rule[7]; // start month > end month
  if (southern) {
    var pt = dstTransitionsUTC(year - 1, rule, offsetMin, 60);
    if (utcMs >= pt.start && utcMs < pt.end) {
      return offsetMin + 60; // still in previous year's DST
    }
  }

  return offsetMin; // standard time
}

// Apply the timezone to the system using E.setDST or E.setTimeZone
function apply() {
  var name = selected();
  if (!name) {
    // Automatic: clear DST and restore the original setTimeZone so the
    // phone/Gadgetbridge can set the timezone again
    if (E.setDST) E.setDST(0,0,0,0,0,0,0,0,0,0,0,0);
    if (global._citytzSetTimeZone) E.setTimeZone = global._citytzSetTimeZone;
    return false;
  }

  var cityData = getCity(name);
  if (!cityData) return false;

  var offsetMin = cityData[1];
  var ruleId = cityData[2];
  if (!global._citytzSetTimeZone) global._citytzSetTimeZone = E.setTimeZone;

  if (ruleId) {
    var d = load();
    var rule = d.rules[ruleId];
    if (rule) {
      // E.setDST(dstOffset, timezone, ...rule)
      E.setDST.apply(E, [60, offsetMin].concat(rule));
      // Prevent Gadgetbridge or other apps from overriding the timezone
      E.setTimeZone = function(){};
      return true;
    }
  }

  // No DST rule - use fixed timezone (E.setTimeZone takes hours)
  E.setTimeZone = global._citytzSetTimeZone;
  E.setTimeZone(offsetMin / 60);
  E.setTimeZone = function(){};
  return true;
}

// Build a continent > country > city picker menu.
// onSelect(cityName) is called when a city is chosen.
// onBack() is called for the back button at the top level.
// options.exclude: array of city names to hide (e.g. already added in worldclock)
// options.title: title for the top-level menu (default "Select City")
// options.showAutomatic: show "Automatic" option at top (default false)
// options.onAutomatic: callback for Automatic selection
// options.current: name of currently selected city (shown with * prefix)
function pickerMenu(onSelect, onBack, options) {
  options = options || {};
  var d = load();
  var exclude = options.exclude || [];
  var title = options.title || "Select City";
  var current = options.current || null;

  // Build continent -> country -> cities tree, excluding filtered cities
  var tree = {};
  d.cities.forEach(function(c) {
    if (exclude.indexOf(c[0]) !== -1) return;
    var continent = c[3] || "Other";
    var country = c[4] || "Unknown";
    if (!tree[continent]) tree[continent] = {};
    if (!tree[continent][country]) tree[continent][country] = [];
    tree[continent][country].push(c);
  });

  var continents = Object.keys(tree).sort();

  function showContinentMenu() {
    var menu = {
      "": { "title": title },
      "< Back": onBack
    };

    if (options.showAutomatic && options.onAutomatic) {
      menu["Automatic"] = options.onAutomatic;
    }

    continents.forEach(function(cont) {
      (function(c) {
        menu[c] = function() { showCountryMenu(c); };
      })(cont);
    });

    E.showMenu(menu);
  }

  function showCountryMenu(continent) {
    var menu = {
      "": { "title": continent },
      "< Back": showContinentMenu
    };

    var countries = Object.keys(tree[continent]).sort();
    countries.forEach(function(country) {
      var cities = tree[continent][country];
      cities.sort(function(a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
      menu[country] = function() { showCityMenu(continent, country); };
    });

    E.showMenu(menu);
  }

  function showCityMenu(continent, country) {
    var menu = {
      "": { "title": country },
      "< Back": function() { showCountryMenu(continent); }
    };

    var cities = tree[continent][country];
    cities.forEach(function(c) {
      (function(cityName) {
        var label = (cityName === current ? "* " : "") + cityName;
        menu[label] = function() { onSelect(cityName); };
      })(c[0]);
    });

    E.showMenu(menu);
  }

  showContinentMenu();
}

// Find the first city whose current offset (including DST) matches the
// system timezone at the given UTC time. Prefers cities whose DST behaviour
// also matches the system (based on offsets 6 months apart). Returns city
// name or null.
function findByOffset(utcMs) {
  var d = load();
  // System timezone offset in minutes (negative, as per JS convention)
  var sysOffsetMin = -new Date(utcMs).getTimezoneOffset();
  var halfYear = 182 * 86400000;
  var sysOtherMin = -new Date(utcMs + halfYear).getTimezoneOffset();
  var cities = d.cities;
  var fallback = null;
  for (var i = 0; i < cities.length; i++) {
    var name = cities[i][0];
    if (localMinutes(name, utcMs) !== sysOffsetMin) continue;
    // Offset at another time of year indicates whether DST is observed
    var cityOtherMin = localMinutes(name, utcMs + halfYear);
    if ((cityOtherMin !== sysOffsetMin) === (sysOtherMin !== sysOffsetMin)) return name;
    if (!fallback) fallback = name;
  }
  return fallback;
}

module.exports = {
  list: list,
  selected: selected,
  select: select,
  getCity: getCity,
  localMinutes: localMinutes,
  apply: apply,
  load: load,
  pickerMenu: pickerMenu,
  findByOffset: findByOffset
};
