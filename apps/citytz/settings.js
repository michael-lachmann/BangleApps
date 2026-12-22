(function(back) {
  var S = require("Storage");
  var data;
  try {
    data = JSON.parse(S.read("citytz.cities.json"));
  } catch(e) {
    E.showMessage("citytz data\nnot found");
    setTimeout(back, 2000);
    return;
  }

  var current = null;
  var s = S.readJSON("citytz.json", true);
  if (s) current = s.city || null;

  // Build continent -> country -> cities tree
  var tree = {};
  data.cities.forEach(function(c) {
    var continent = c[3] || "Other";
    var country = c[4] || "Unknown";
    if (!tree[continent]) tree[continent] = {};
    if (!tree[continent][country]) tree[continent][country] = [];
    tree[continent][country].push(c);
  });

  // Sort continents and countries alphabetically
  var continents = Object.keys(tree).sort();

  function showContinentMenu() {
    var menu = {
      "": { "title": "City Timezone" },
      "< Back": back,
      "Automatic": {
        value: current === null,
        onchange: function() {
          S.write("citytz.json", { city: null });
          load("setting.app.js");
        }
      }
    };

    continents.forEach(function(cont) {
      menu[cont] = function() { showCountryMenu(cont); };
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
      // Sort cities alphabetically within country
      cities.sort(function(a, b) { return a[0].localeCompare(b[0]); });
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
      var cityName = c[0];
      menu[cityName] = {
        value: current === cityName,
        onchange: function() {
          S.write("citytz.json", { city: cityName });
          load("setting.app.js");
        }
      };
    });

    E.showMenu(menu);
  }

  showContinentMenu();
})