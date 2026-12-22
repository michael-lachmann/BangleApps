/* World Clock - shows time in multiple cities with DST support
 * Depends on citytz module for timezone calculations
 */

var citytz = require("citytz");
var S = require("Storage");

// Load saved city list, or migrate from old worldclock.settings.json
var cities = S.readJSON("worldclock.json", true);
if (!cities || !cities.cities) {
  // Migrate from old format: [[name, offsetHours], ...]
  var old = S.readJSON("worldclock.settings.json", true) || [];
  cities = { cities: old.map(function(o) { return o[0]; }) };
  S.writeJSON("worldclock.json", cities);
}

// Ensure the currently selected city is in the display list
var currentCity = citytz.selected();
if (currentCity) {
  if (cities.cities.indexOf(currentCity) === -1) {
    cities.cities.unshift(currentCity);
    S.writeJSON("worldclock.json", cities);
  }
} else {
  // No city selected: if no timezone has been configured yet (no citytz.json,
  // so not an explicit "Automatic" selection) and the system offset isn't UTC
  // (the default/unset value), try to find a matching city and add it.
  var tzConfig = S.readJSON("citytz.json", true);
  if (!tzConfig && -new Date().getTimezoneOffset() !== 0) {
    var match = citytz.findByOffset(Date.now());
    if (match && cities.cities.indexOf(match) === -1) {
      cities.cities.unshift(match);
      S.writeJSON("worldclock.json", cities);
    }
  }
}

var drawTimeout;
var lcdHandler;

function draw() {
  g.reset().clear();
  var now = Date.now();
  var utcNow = now; // Date.now() is already UTC ms

  // Draw primary time (system timezone)
  var d = new Date();
  g.setFontAlign(0, 0).setFont("6x8", 5);
  var timeStr = require("locale").time(d, 1);
  g.clearRect(0, 20, g.getWidth(), 50);
  g.drawString(timeStr, g.getWidth()/2, 35, true);

  // Draw date
  g.setFont("6x8", 2);
  var month = require("locale").month(d, 1);
  var dow = require("locale").dow(d, 1);
  g.drawString(dow + " " + month + " " + d.getDate(), g.getWidth()/2, 55, true);

  // Draw city list
  var y = 80;
  var lineH = 20;
  g.setFont("6x8", 2);

  cities.cities.forEach(function(cityName, i) {
    if (y > g.getHeight() - 10) return; // no more room

    var offsetMin = citytz.localMinutes(cityName, utcNow);
    // Minutes since 1970 in the city's time (no UTC Date methods needed)
    var mins = Math.floor(utcNow / 60000) + offsetMin;
    var m = mins % 1440;
    var hh = Math.floor(m / 60), mm = m % 60;
    var cityTime = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;

    var localMins = Math.floor(utcNow / 60000) - d.getTimezoneOffset();
    var dayDiff = Math.floor(mins / 1440) - Math.floor(localMins / 1440);

    var dayStr = dayDiff > 0 ? "+" + dayDiff : dayDiff < 0 ? String(dayDiff) : "";

    g.setFontAlign(-1, 0);
    g.drawString(cityName, 5, y, true);
    g.setFontAlign(1, 0);
    g.drawString(cityTime, g.getWidth() - 5, y, true);
    if (dayStr) {
      g.setFontAlign(0, 0);
      g.drawString(dayStr, g.getWidth()/2, y, true);
    }

    y += lineH;
  });

  // Schedule next redraw aligned to minute
  if (drawTimeout) clearTimeout(drawTimeout);
  drawTimeout = setTimeout(draw, 60000 - (Date.now() % 60000));
}

// Touch handling: tap a city to switch to it
var touchHandler = function(btn, e) {
  if (!e) return;
  var y = e.y;
  var startY = 80;
  var lineH = 20;
  var idx = Math.floor((y - startY) / lineH);
  if (idx >= 0 && idx < cities.cities.length) {
    var cityName = cities.cities[idx];
    E.showPrompt("Switch watch to\n" + cityName + "?").then(function(v) {
      if (v) {
        citytz.select(cityName);
        citytz.apply();
      }
      load("worldclock.app.js"); // also redraws after "No"
    });
  }
};

// Menu for adding/removing cities
function showWorldClockMenu() {
  var menu = {
    "": { "title": "World Clock" },
    "< Back": function() {
      load("worldclock.app.js");
    },
    "Add City": function() {
      citytz.pickerMenu(
        function onSelect(cityName) {
          cities.cities.push(cityName);
          S.writeJSON("worldclock.json", cities);
          load("worldclock.app.js");
        },
        function() {
          showWorldClockMenu();
        },
        {
          title: "Add City",
          exclude: cities.cities
        }
      );
    }
  };
  // Remove cities
  cities.cities.forEach(function(c) {
    (function(cityName) {
      menu["Remove " + cityName] = function() {
        E.showPrompt("Remove " + cityName + "?").then(function(v) {
          if (v) {
            cities.cities = cities.cities.filter(function(x) { return x !== cityName; });
            S.writeJSON("worldclock.json", cities);
          }
          load("worldclock.app.js");
        });
      };
    })(c);
  });
  E.showMenu(menu);
}

Bangle.setUI({
  mode: "custom",
  btn: showWorldClockMenu,
  touch: touchHandler
});

// Clean up on exit
Bangle.on("lock", function(locked) {
  if (locked) {
    if (drawTimeout) { clearTimeout(drawTimeout); drawTimeout = undefined; }
  }
});

// Stop updates when LCD is off, restart when on
lcdHandler = function(on) {
  if (on) {
    draw();
  } else {
    if (drawTimeout) { clearTimeout(drawTimeout); drawTimeout = undefined; }
  }
};
Bangle.on("lcdPower", lcdHandler);

// Ask about custom.html before first draw
if (S.read("worldclock.custom.html")) {
  // Old custom.html exists - warn user
  E.showMessage("World Clock\nhas been updated.\n\nOld custom.html\nsettings are kept\nbut no longer used.\n\nBTN1 to continue");
  setWatch(function() {
    Bangle.removeListener("lcdPower", lcdHandler);
    Bangle.on("lcdPower", lcdHandler);
    draw();
  }, BTN1, { repeat: false });
} else {
  Bangle.loadWidgets();
  Bangle.drawWidgets();
  draw();
}