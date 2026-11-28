// Runs in every page of the app's windows (main.rs, initialization_script): no web view menu (Back, Forward, Stop, Reload)
// on a right click. A field where text is typed keeps its menu (copy, paste); a page's own menu is not touched.
(function(){
  'use strict';
  var TYPING = 'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type]), input[type="text"], input[type="search"], ' +
    'input[type="url"], input[type="email"], input[type="tel"], input[type="password"], input[type="number"]';
  // the last listener in line (window, bubbling): the page's own handlers see the event as it came
  window.addEventListener('contextmenu', function(e){
    var t = e.target && (e.target.nodeType === 1 ? e.target : e.target.parentElement);
    if(!(t && t.closest(TYPING))) e.preventDefault();
  });
})();
