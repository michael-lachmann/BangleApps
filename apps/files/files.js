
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
      fontHeight: 16,
    },
    '< Back': () => showMainMenu(),
    /*LANG*/'Manual': ()=> showSortAppsManually(),
    /*LANG*/'Alphabetic': ()=> showAlphMenu(),
  };
  E.showMenu(sorterMenu);
}

function showAlphMenu() {
  const alphMenu = {
    '': {
      'title': /*LANG*/'Alphabetic Sort',
      fontHeight: 16,
    },
    '< Back': () => showSortAppsMenu(),
    /*LANG*/'Ascending': () => {
      E.showMessage(/*LANG*/'Sorting:\nAlphabetically\nascending ...');
      sortAlphabet(false);
    },
    /*LANG*/'Descending': () => {
      E.showMessage(/*LANG*/'Sorting:\nAlphabetically\ndescending ...');
      sortAlphabet(true);
    }
  };
  E.showMenu(alphMenu);
}

let manualOrderShown = false;

function showSortAppsManually() {
  // Restore saved manual order when entering from the sorter menu
  if (!manualOrderShown) {
    const savedOrder = store.readJSON('manual_order.json', 1);
    if (savedOrder && savedOrder.apps) restoreManualOrder(savedOrder);
    manualOrderShown = true;
  }

  const appsSorterMenu = {
    '': {
      'title': /*LANG*/'Sort: manually',
      fontHeight: 16,
    },
    '< Back': () => {
      saveManualOrder();
      manualOrderShown = false;
      showSortAppsMenu();
    },
  };
  let appList = getAppsList();
  if (appList.length > 0) {
    appList.forEach(app => {
      appsSorterMenu[app.name] = () => showRepositionMenu(app);
    });
  } else {
    appsSorterMenu[/*LANG*/'...No Apps...'] = {
      value: undefined,
      format: ()=> '',
      onchange: ()=> {}
    };
  }
  E.showMenu(appsSorterMenu);
}

function saveManualOrder() {
  const apps = getAppsList();
  const order = {};
  apps.forEach((app, index) => {
    order[app.id] = index;
  });
  store.writeJSON('manual_order.json', { apps: order });
}

function restoreManualOrder(savedOrder) {
  if (!savedOrder || !savedOrder.apps) return;
  
  const apps = getAppsList();
  apps.forEach(app => {
    if (savedOrder.apps[app.id] !== undefined) {
      setSortorder(app, savedOrder.apps[app.id]);
    }
  });
  store.erase('launch.cache.json');
}

function showRepositionMenu(app) {
  const W = g.getWidth();
  const buttons = [
    {x:0,    y:44,  w:W/2, label:'Top',    move:(i,n)=>0},
    {x:0,    y:88,  w:W/2, label:'Bottom', move:(i,n)=>n-1},
    {x:W/2,  y:44,  w:W/2, label:'Up',     move:(i,n)=>Math.max(0,i-1)},
    {x:W/2,  y:88,  w:W/2, label:'Down',   move:(i,n)=>Math.min(n-1,i+1)},
    {x:0,    y:132, w:W,   label:'Done'}
  ];
  const done = () => showSortAppsManually();

  function draw() {
    const list = getAppsList();
    const pos = list.findIndex(a => a.id === app.id) + 1;
    g.reset().clear();
    g.setFontAlign(0,0).setFont('6x8',2).drawString(app.name, W/2, 12);
    g.drawString(pos+'/'+list.length, W/2, 32);
    buttons.forEach(b => {
      g.drawRect(b.x+2, b.y+2, b.x+b.w-3, b.y+41);
      g.drawString(b.label, b.x+b.w/2, b.y+22);
    });
  }

  function press(b) {
    if (!b.move) return done();
    const list = getAppsList();
    const i = list.findIndex(a => a.id === app.id);
    const item = list.splice(i,1)[0];
    list.splice(b.move(i, list.length+1), 0, item);
    list.forEach(setSortorder);
    store.erase('launch.cache.json'); // make the launcher re-sort
    draw();
  }

  Bangle.setUI({ // replaces the menu's touch and button handlers
    mode: 'custom',
    btn: done,
    touch: (_, e) => {
      const b = buttons.find(b => e.x>=b.x && e.x<b.x+b.w && e.y>=b.y && e.y<b.y+44);
      if (b) { Bangle.buzz(30); press(b); }
    }
  });
  draw();
}

function setSortorder(app, val) {
  const info = store.readJSON(app.id + '.info', 1);
  info.sortorder = val;
  store.write(app.id + '.info', JSON.stringify(info));
}

// Same order as the launcher: sortorder first, then name
function getAppsList() {
  return store.list(/\.info$/).map(f => store.readJSON(f, 1) || {})
    .filter(a => a.id && (!a.type || ['app','clock','launch'].includes(a.type)))
    .map(a => ({id: a.id, name: a.name, sortorder: 0|a.sortorder}))
    .sort((a,b) => (a.sortorder - b.sortorder) || sortHelper()(a,b));
}

function sortAlphabet(desc) {
  const apps = getAppsList().sort(sortHelper());
  if (desc) apps.reverse();
  apps.forEach(setSortorder);
  store.erase('launch.cache.json');
  showSortAppsMenu();
}

function sortHelper() {
  return (a, b) => (a.name > b.name) - (a.name < b.name);
}

showMainMenu();
