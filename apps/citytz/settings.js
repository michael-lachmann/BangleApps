(function(back) {
  var citytz = require("citytz");

  citytz.pickerMenu(
    function onSelect(cityName) {
      // City selected - save and apply
      citytz.select(cityName);
      citytz.apply();
      load("setting.app.js");
    },
    back,
    {
      title: "City Timezone",
      current: citytz.selected(),
      showAutomatic: true,
      onAutomatic: function() {
        citytz.select(null);
        citytz.apply();
        load("setting.app.js");
      }
    }
  );
})