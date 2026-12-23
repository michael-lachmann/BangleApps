var ExStats = require("exstats");
var B2 = process.env.HWVERSION===2;
var Layout = require("Layout");
var locale = require("locale");
var fontHeading = "6x8:2";
var fontValue = B2 ? "6x15:2" : "6x8:3";
var fontBottom = B2 ? "6x15:2" : "6x8:2";
var headingCol = "#888";
var fixCount = 0;
var isMenuDisplayed = false;

g.clear();
Bangle.loadWidgets();
Bangle.drawWidgets();

// ---------------------------
let settings = Object.assign({
  record: true,
  B1: "dist",
  B2: "time",
  B3: "pacea",
  B4: "bpm",
  B5: "step",
  B6: "caden",
  paceLength: 1000,
  units: "auto", // "auto", "metric", or "imperial"
  notify: {
    dist: {
      value: 0,
      notifications: [],
    },
    step: {
      value: 0,
      notifications: [],
    },
    time: {
      value: 0,
      notifications: [],
    },
  },
}, require("Storage").readJSON("run.json", 1) || {});

// Determine units based on settings or locale
function getUnits() {
  if (settings.units !== "auto") return settings.units;
  // Use locale to determine units
  const lang = locale.lang || "en_GB";
  // Check if locale uses imperial units (en_US, en_GB imperial, etc.)
  if (lang.startsWith("en_US") || lang.includes("imperial")) return "imperial";
  return "metric";
}

var statIDs = [settings.B1,settings.B2,settings.B3,settings.B4,settings.B5,settings.B6].filter(s=>s!=="");
var exs = ExStats.getStats(statIDs, settings);

// Override getString for distance and speed stats to use our units
const units = getUnits();
if (units === "imperial") {
  if (exs.stats.dist) {
    const origGetDist = exs.stats.dist.getString;
    exs.stats.dist.getString = function() {
      const meters = this.getValue();
      const miles = meters / 1609.34;
      if (miles < 0.2) {
        const yards = meters / 0.9144;
        return Math.round(yards) + "yd";
      }
      return miles.toFixed(2) + "mi";
    };
  }
  if (exs.stats.speed) {
    exs.stats.speed.getString = function() {
      const kph = this.getValue();
      const mph = kph / 1.60934;
      return mph.toFixed(1) + "mph";
    };
  }
  if (exs.stats.altg || exs.stats.altb) {
    const altStat = exs.stats.altg || exs.stats.altb;
    altStat.getString = function() {
      const meters = this.getValue();
      if (meters === undefined) return "-";
      const feet = meters * 3.28084;
      return Math.round(feet) + "ft";
    };
  }
}
// ---------------------------

function setStatus(running) {
  layout.button.label = running ? "STOP" : "START";
  layout.status.label = running ? "ON" : "OFF";
  layout.status.bgCol = running ? "#0f0" : "#f00";
  layout.render();
}

// Called to start/stop running
function onStartStop() {
  var running = !exs.state.active;
  var shouldResume = false;
  var promise = Promise.resolve();

  if (running && exs.state.duration > 10000) { // if more than 10 seconds of duration, ask if we should resume?
    promise = promise.
      then(() => {
        isMenuDisplayed = true;
        return E.showPrompt("Resume run?",{title:"Run"});
      }).then(r => {
        isMenuDisplayed = false;
        layout.setUI(); // grab our input handling again
        layout.forgetLazyState();
        layout.render();
        shouldResume = r;
      });
  }

  // start/stop recording
  // Do this first in case recorder needs to prompt for
  // an overwrite before we start tracking exstats
  if (settings.record && WIDGETS["recorder"]) {
    if (running) {
      isMenuDisplayed = true;
      promise = promise.
        then(() => WIDGETS["recorder"].setRecording(true, { force : shouldResume?"append":undefined })).
        then(() => {
          isMenuDisplayed = false;
          layout.setUI(); // grab our input handling again
          layout.forgetLazyState();
          layout.render();
        });
    } else {
      promise = promise.then(
        () => WIDGETS["recorder"].setRecording(false)
      );
    }
  }

  promise.then(() => {
    if (running) {
      if (shouldResume)
        exs.resume()
      else
        exs.start();
    } else {
      exs.stop();
    }
    // if stopping running, don't clear state
    // so we can at least refer to what we've done
    setStatus(running);
  });
}
function drawInk(l) {
  g.setFont(l.font).setFontAlign(0,-1)
   .drawString(l.label, l.x+(l.w>>1)+(0|l.dx), l.y+((l.h-l.ink)>>1));
}
function cell(height, ink, opts) {
  return Object.assign({type:"custom", render:drawInk, height:height, ink:ink, fillx:1}, opts);
}
var lc = [];
// Load stats in pair by pair
for (var i=0;i<statIDs.length;i+=2) {
  var sa = exs.stats[statIDs[i+0]];
  var sb = exs.stats[statIDs[i+1]];
  lc.push({ type:"h", filly:1, c:[
    sa?{type:"txt", font:fontHeading, label:sa.title.toUpperCase(), fillx:1, col:headingCol }:{},
    sb?{type:"txt", font:fontHeading, label:sb.title.toUpperCase(), fillx:1, col:headingCol }:{}
  ]}, { type:"h", filly:1, c:[
    sa?cell(24, 22, {font:fontValue, label:sa.getString(), id:sa.id}):{},
    sb?cell(24, 22, {font:fontValue, label:sb.getString(), id:sb.id}):{}
  ]});
  if (sa) sa.on('changed', e=>layout[e.id].label = e.getString());
  if (sb) sb.on('changed', e=>layout[e.id].label = e.getString());
}
// At the bottom put time/GPS state/etc
lc.push({ type:"h", filly:1, c:[
  cell(26, 22, {font:fontBottom, label:"GPS", id:"gps", dx:-4, bgCol:"#f00"}),
  cell(26, 22, {font:fontBottom, label:"00:00", id:"clock", width:66, fillx:0, bgCol:g.theme.fg, col:g.theme.bg}),
  cell(26, 22, {font:fontBottom, label:"---", id:"status"})
]});
// Now calculate the layout
var layout = new Layout( {
  type:"v", c: lc
},{lazy:true, btns:[{ label:"---", cb: onStartStop, id:"button"}]});
layout.button.font = "6x8:2";
delete lc;
setStatus(exs.state.active);
layout.render();

function configureNotification(stat) {
  stat.on('notify', (e)=>{
    settings.notify[e.id].notifications.reduce(function (promise, buzzPattern) {
        return promise.then(function () {
          return Bangle.buzz(buzzPattern[0], buzzPattern[1]);
        });
    }, Promise.resolve());
  });
}

Object.keys(settings.notify).forEach((statType) => {
  if (settings.notify[statType].increment > 0 && exs.stats[statType]) {
      configureNotification(exs.stats[statType]);
  }
});

// Handle GPS state change for icon
Bangle.on("GPS", function(fix) {
  layout.gps.bgCol = fix.fix ? "#0f0" : "#f00";
  if (!fix.fix) return; // only process actual fixes
  if (fixCount++ === 0) {
    Bangle.buzz(); // first fix, does not need to respect quiet mode
  }
});
// We always call ourselves once a second to update
setInterval(function() {
  layout.clock.label = locale.time(new Date(),1);
  if (!isMenuDisplayed) layout.render();
}, 1000);
