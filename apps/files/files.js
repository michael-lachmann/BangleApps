const store = require('Storage');

function showMainMenu() {
  const mainmenu = {
    '': {
      'title': /*LANG*/'App Manager',
    },
    '< Back': ()=> {load();},
    /*LANG*/'Sort Apps': () => showSortAppsMenu(),
    /*LANG*/'Manage Apps': ()=> showApps(),
    /*LANG*/'Compact': () => {
      E.showMessage(/*LANG*/'Compacting...');
      try {
        store.compact();
      } catch (e) {
      }
      showMainMenu();
    },
    /*LANG*/'Free': {
      value: undefined,
      format: (v) => {
        return store.getFree();
      },
      onchange: () => {}
    },
  };
  E.showMenu(mainmenu);
}

function isGlob(f) {
  return /[?*]/.test(f);
}

function globToRegex(pattern) {
  const ESCAPE = '.*+-?^${}()|[]\\';
  const regex = pattern.replace(/./g, c => {
    switch (c) {
      case '?': return '.';
      case '*': return '.*';
      default: return ESCAPE.includes(c) ? ('\\' + c) : c;
    }
  });
  return new RegExp('^'+regex+'$');
}

function eraseFiles(info) {
  info.files.split(",").forEach(f=>store.erase(f));
}

function eraseData(info) {
  if(!info.data) return;
  const d=info.data.split(';'),
    files=d[0].split(','),
    sFiles=(d[1]||'').split(',');
  let erase = f=>store.erase(f);
  files.forEach(f=>{
    if (!isGlob(f)) erase(f);
    else store.list(globToRegex(f)).forEach(erase);
  });
  erase = sf=>store.open(sf,'r').erase();
  sFiles.forEach(sf=>{
    if (!isGlob(sf)) erase(sf);
    else store.list(globToRegex(sf+'\u0001'))
      .forEach(fs=>erase(fs.substring(0,fs.length-1)));
  });
}
function eraseApp(app, files,data) {
  E.showMessage(/*LANG*/'Erasing\n' + app.name + '...');
  var info = store.readJSON(app.id + ".info", 1)||{};
  if (files) eraseFiles(info);
  if (data) eraseData(info);
}
function eraseOne(app, files,data){
  E.showPrompt(/*LANG*/'Erase\n'+app.name+'?').then((v) => {
    if (v) {
      Bangle.buzz(100, 1);
      eraseApp(app, files, data);
      showApps();
    } else {
      showAppMenu(app);
    }
  });
}
function eraseAll(apps, files,data) {
  E.showPrompt(/*LANG*/'Erase all?').then((v) => {
    if (v) {
      Bangle.buzz(100, 1);
      apps.forEach(app => eraseApp(app, files, data));
    }
    showApps();
  });
}

function showAppMenu(app) {
  let appmenu = {
    '': {
      'title': app.name,
    },
    '< Back': () => showApps(),
    /*LANG*/'Reposition': () => showRepositionMenu(app),
  };
  if (app.hasData) {
    appmenu[/*LANG*/'Erase Completely']    = () => eraseOne(app, true, true);
    appmenu[/*LANG*/'Erase App,Keep Data'] = () => eraseOne(app, true, false);
    appmenu[/*LANG*/'Only Erase Data']     = () => eraseOne(app, false, true);
  } else {
    appmenu[/*LANG*/'Erase'] = () => eraseOne(app, true, false);
  }
  E.showMenu(appmenu);
}

function showApps() {
  const appsmenu = {
    '': {
      'title': /*LANG*/'Apps',
    },
    '< Back': () => showMainMenu(),
  };

  var list = store.list(/\.info$/).filter((a)=> {
    return a !== 'setting.info';
  }).map((a)=> {
    let app = store.readJSON(a, 1) || {};
    return {id: app.id, name: app.name, hasData: !!app.data};
  }).sort(sortHelper());

  if (list.length > 0) {
    list.reduce((menu, app) => {
      menu[app.name] = () => showAppMenu(app);
      return menu;
    }, appsmenu);
    appsmenu[/*LANG*/'Erase All'] = () => {
      E.showMenu({
        '': {'title': /*LANG*/'Erase All'},
        /*LANG*/'Erase Everything':     () => eraseAll(list, true, true),
        /*LANG*/'Erase Apps,Keep Data': () => eraseAll(list, true, false),
        /*LANG*/'Only Erase Data':      () => eraseAll(list, false, true),
        '< Back': () => showApps(),
      });
    };
  } else {
    appsmenu[/*LANG*/'...No Apps...'] = {
      value: undefined,
      format: ()=> '',
      onchange: ()=> {}
    };
  }
  E.showMenu(appsmenu);
}

function showSortAppsMenu() {
  const sorterMenu = {
    '': {
      'title': /*LANG*/'App Sorter',
    },
    '< Back': () => showMainMenu(),
    /*LANG*/'Sort: manually': ()=> showSortAppsManually(),
    /*LANG*/'Sort: alph. ASC': () => {
      E.showMessage(/*LANG*/'Sorting:\nAlphabetically\nascending ...');
      sortAlphabet(false);
    },
    'Sort: alph. DESC': () => {
      E.showMessage(/*LANG*/'Sorting:\nAlphabetically\ndescending ...');
      sortAlphabet(true);
    }
  };
  E.showMenu(sorterMenu);
}

function showSortAppsManually() {
  const appsSorterMenu = {
    '': {
      'title': /*LANG*/'Sort: manually',
    },
    '< Back': () => showSortAppsMenu(),
  };
  let appList = getAppsList();
  if (appList.length > 0) {
    appList.reduce((menu, app, index) => {
      menu[app.name] = {
        value: index + 1,
        format: () => {
          const list = getAppsList();
          const idx = list.findIndex(a => a.id === app.id);
          return `${app.name}\nPosition: ${idx + 1}/${list.length}`;
        },
        onchange: val => {
          const list = getAppsList();
          const currentIdx = list.findIndex(a => a.id === app.id);
          const newPos = val - 1;
          
          if (newPos < 0 || newPos >= list.length) return;
          
          // Reorder the list
          const appInfo = list.splice(currentIdx, 1)[0];
          list.splice(newPos, 0, appInfo);
          
          // Update sortorder for all apps
          list.forEach((a, i) => {
            setSortorder(a, i);
          });
          
          showSortAppsManually();
        }
      };
      return menu;
    }, appsSorterMenu);
  } else {
    appsSorterMenu[/*LANG*/'...No Apps...'] = {
      value: undefined,
      format: ()=> '',
      onchange: ()=> {}
    };
  }
  E.showMenu(appsSorterMenu);
}

function showRepositionMenu(app) {
  const list = getAppsList();
  const currentIndex = list.findIndex(a => a.id === app.id);
  const position = currentIndex + 1;
  const total = list.length;
  
  function reposition(action) {
    let newIndex = currentIndex;
    
    switch(action) {
      case 'top':
        newIndex = 0;
        break;
      case 'bottom':
        newIndex = total - 1;
        break;
      case 'up':
        newIndex = Math.max(0, currentIndex - 1);
        break;
      case 'down':
        newIndex = Math.min(total - 1, currentIndex + 1);
        break;
      case 'cancel':
        showSortAppsManually();
        return;
    }
    
    if (newIndex !== currentIndex) {
      const appInfo = list.splice(currentIndex, 1)[0];
      list.splice(newIndex, 0, appInfo);
      
      list.forEach((a, i) => {
        setSortorder(a, i);
      });
    }
    
    showSortAppsManually();
  }
  
  g.reset().fillRect(0, 0, 240, 240).setColor(g.BLACK);
  g.setFontAlign(0, 0).setFont('6x8', 2);
  g.drawString(app.name, 120, 30);
  g.drawString(`Position: ${position}/${total}`, 120, 55);
  
  // Button dimensions
  const btnWidth = 100;
  const btnHeight = 60;
  const gap = 20;
  const startY = 90;
  
  function drawButton(x, y, label, icon) {
    g.setColor(g.WHITE).fillRect(x, y, x + btnWidth, y + btnHeight);
    g.setColor(g.BLACK).drawRect(x, y, x + btnWidth, y + btnHeight);
    g.setFontAlign(0, 0).setFont('6x8', 1);
    g.drawString(icon, x + btnWidth/2, y + btnHeight/3);
    g.drawString(label, x + btnWidth/2, y + btnHeight*2/3);
  }
  
  // Grid layout
  const leftX = 20;
  const rightX = 120;
  
  drawButton(leftX, startY, 'Top', '↥');
  drawButton(rightX, startY, 'Bottom', '↧');
  drawButton(leftX, startY + btnHeight + gap, 'Up', '↑');
  drawButton(rightX, startY + btnHeight + gap, 'Down', '↓');
  
  // Cancel button at bottom center
  const cancelX = (240 - btnWidth) / 2;
  const cancelY = startY + (btnHeight + gap) * 2;
  drawButton(cancelX, cancelY, 'Cancel', '✗');
  
  // Setup touch/click handling
  function onTouch(x, y) {
    if (y >= startY && y < startY + btnHeight) {
      if (x >= leftX && x < leftX + btnWidth) reposition('top');
      else if (x >= rightX && x < rightX + btnWidth) reposition('bottom');
    } else if (y >= startY + btnHeight + gap && y < startY + btnHeight*2 + gap) {
      if (x >= leftX && x < leftX + btnWidth) reposition('up');
      else if (x >= rightX && x < rightX + btnWidth) reposition('down');
    } else if (y >= cancelY && y < cancelY + btnHeight) {
      reposition('cancel');
    }
  }
  
  Bangle.on('touch', onTouch);
  
  // Also handle button presses for navigation
  setWatch(() => reposition('cancel'), BTN1, {repeat: false, debounce: true});
  setWatch(() => {}, BTN2, {repeat: false}); // Ignore middle button
  setWatch(() => reposition('cancel'), BTN3, {repeat: false, debounce: true});
}

function setSortorder(app, val) {
  app = store.readJSON(app.id + '.info', 1);
  app.sortorder = val;
  store.write(app.id + '.info', JSON.stringify(app));
}

function getAppsList() {
  return store.list('.info').map((a)=> {
    let app = store.readJSON(a, 1) || {};
    if (app.type !== 'widget') {
      return {id: app.id, name: app.name, sortorder: app.sortorder};
    }
  }).filter((a) => a).sort(sortHelper());
}

function sortAlphabet(desc) {
  let appsSorted = desc ? getAppsList().reverse() : getAppsList();
  appsSorted.forEach((a, i) => {
    setSortorder(a, i);
  });
  showSortAppsMenu();
}

function sortHelper() {
  return (a, b) => (a.name > b.name) - (a.name < b.name);
}

showMainMenu();
