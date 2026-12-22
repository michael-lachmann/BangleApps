// citytz locale menu extension
// Adds "City: <name>" entry to Settings > System > Locale menu
// Convention: Storage files named *.locale.menu.js are picked up by the
// Settings app's addExtensions() hook. Filename must be <= 28 characters.
(function(menu, open) {
  var citytz = require("citytz");
  var current = citytz.selected();
  var label = current ? /*LANG*/"City: " + current : /*LANG*/"City";
  menu[label] = function() {
    open(eval(require("Storage").read("citytz.settings.js")));
  };
})