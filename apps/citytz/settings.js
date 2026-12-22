(function(back) {
  var citytz = require("citytz");

  citytz.pickerMenu(
    function onSelect(cityName) {
      // City selected - save and reload Settings to apply
      citytz.select(cityName);
      load("setting.app.js");
    },
    back,
    {
      title: "City Timezone",
      showAutomatic: true,
      onAutomatic: function() {
        citytz.select(null);
        load("setting.app.js");
      }
    }
  );
})